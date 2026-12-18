"""A parametrised `/admin/rbac` JSON router. The admin UI lives in the shared
front-end library (`m-dpp-common/frontend`), never here.

Everything here treats roles and entity types as **data**:

- roles come from the service's `roles` table (list / create / deactivate here);
- entity types are the keys of `resource_tables` — the service's attrs-bearing
  entities (e.g. ``{"products": Product, "organisations": Organisation}``);
- attributes live in the `rbac_attributes` registry per entity type, either
  *discovered* from stored ``attrs`` (``POST /sync-attrs``) or registered
  *manually* (``POST /attributes`` — for computed fields that are never stored).
  Nothing is ever hard-deleted: ``DELETE /attributes/{id}`` RETIRES a row (any
  origin — a typo key sync picked up once is the common case), keeping its
  permission rows so ``POST /attributes/{id}/restore`` brings back exactly the
  governance it had. While retired the engine ignores those rows and sync skips
  the key; registering a retired key again by hand restores it.

Creating a role or registering an attribute fans out the missing permission rows
so the grid stays complete (see :mod:`m_dpp_common.rbac.seed`).

**Gating.** When ``get_principal`` and ``rbac_engine`` are given, every endpoint
except the reference reads (``/entity-types``, ``/roles``, ``/organisation-roles``
GET) passes the resource gate for ``resource_type`` (default ``"rbac"``): GET →
read, POST → create, PATCH → update, DELETE → delete. Without them the router is
open (the pre-0.10 behaviour) — a service should seed a policy for ``"rbac"`` and
pass both.

**What a service mounts.** Roles and organisation-role assignments live in
m-dpp-identity and nowhere else, so an app that has no ``roles`` table passes
``include_roles=False`` / ``include_organisation_roles=False`` and keeps only the
attribute and resource matrices, which *are* per app. Identity mounts both and
supplies the two hooks below, because assigning a role is an act it must guard
(the platform organisation may hold no operating role) and record (the audit
trail exists to answer "who granted this?").
"""

import re
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, field_validator
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from m_dpp_common.rbac.models import ATTR_ORIGIN_DISCOVERED, ATTR_ORIGIN_MANUAL
from m_dpp_common.rbac.seed import fan_out_attribute, fan_out_role

_ROLE_NAME_RE = re.compile(r"^[a-z][a-z0-9_]{1,63}$")
_ATTR_KEY_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_.\-]{0,127}$")


# ------------------------------------------------------------------ schemas

class RoleCreate(BaseModel):
    name: str
    label: str | None = None
    description: str = ""

    @field_validator("name")
    @classmethod
    def _slug(cls, v: str) -> str:
        v = v.strip()
        if not _ROLE_NAME_RE.fullmatch(v):
            raise ValueError("role name must be snake_case: lowercase letters, digits, '_' (2–64 chars)")
        return v


class RoleUpdate(BaseModel):
    label: str | None = None
    description: str | None = None
    active: bool | None = None


class AttributeCreate(BaseModel):
    entity_type: str
    attr_key: str
    description: str = ""

    @field_validator("attr_key")
    @classmethod
    def _key(cls, v: str) -> str:
        v = v.strip()
        if not _ATTR_KEY_RE.fullmatch(v):
            raise ValueError("attribute key has an unsupported character or is too long")
        return v


class AttrPermissionUpdate(BaseModel):
    can_read: bool | None = None
    can_write: bool | None = None


class OrganisationRoleCreate(BaseModel):
    organisation_id: uuid.UUID
    role_name: str


class ResourcePermissionUpdate(BaseModel):
    can_list: bool | None = None
    can_read: bool | None = None
    can_create: bool | None = None
    can_update: bool | None = None
    can_delete: bool | None = None


# ------------------------------------------------------------------ helpers

def _attr_keys_sql(table: str):
    """SQL selecting every distinct `attrs` key stored in one entity table."""
    if not table.isidentifier():
        raise ValueError(f"unsafe table name: {table!r}")
    return text(
        f"SELECT DISTINCT jsonb_object_keys(attrs) AS attr_key "
        f"FROM {table} WHERE jsonb_typeof(attrs) = 'object' ORDER BY attr_key"
    )


def _role_out(r) -> dict:
    return {
        "name": r.name,
        "label": r.label or r.name,
        "description": r.description,
        "active": r.active,
        "sort_order": r.sort_order,
    }


def _attribute_out(a) -> dict:
    removed_at = getattr(a, "removed_at", None)
    return {
        "id": str(a.id),
        "entity_type": a.entity_type,
        "attr_key": a.attr_key,
        "origin": a.origin,
        "description": a.description,
        "removed_at": removed_at.isoformat() if removed_at else None,
    }


def _perm_out(p) -> dict:
    return {
        "id": str(p.id),
        "entity_type": p.entity_type,
        "attr_key": p.attr_key,
        "role_name": p.role_name,
        "can_read": p.can_read,
        "can_write": p.can_write,
    }


def _res_perm_out(p) -> dict:
    return {
        "id": str(p.id),
        "resource_type": p.resource_type,
        "role_name": p.role_name,
        "can_list": p.can_list,
        "can_read": p.can_read,
        "can_create": p.can_create,
        "can_update": p.can_update,
        "can_delete": p.can_delete,
    }


# ----------------------------------------------------------- one mounting

@dataclass(frozen=True)
class _Mounting:
    """What one mounted router works with: the service's models, its gate, and
    the hooks it gave. Built once by `make_rbac_router`; the handlers read it."""

    get_db: Callable
    Role: Any
    AttrPermission: Any
    RbacAttribute: Any
    OrganisationRole: Any
    ResourcePermission: Any
    organisation_model: Any
    entity_types: list[str]
    all_resource_types: list[str]
    attr_keys_sql: dict
    #: action → the dependency that asks the resource gate (a no-op on an open router)
    gate: Callable
    #: the acting principal, as a dependency (None on an open router)
    principal: Any
    validate_organisation_role: Callable | None
    validate_organisation_role_removal: Callable | None
    validate_role_update: Callable | None
    on_organisation_role_change: Callable | None

    async def fan_out(self, db: AsyncSession, entity_type: str, attr_key: str) -> int:
        """The permission rows an attribute lacks, one per role."""
        return await fan_out_attribute(
            db, entity_type, attr_key, role_model=self.Role, attr_permission_model=self.AttrPermission
        )


def _gate(get_db, get_principal, rbac_engine, resource_type: str) -> Callable:
    """action → dependency. With a principal source and an engine every gated
    endpoint asks the resource gate; without them the router is open."""
    if get_principal is not None and rbac_engine is not None:
        def gate(action: str):
            async def _dep(db: AsyncSession = Depends(get_db), principal: dict = Depends(get_principal)):
                await rbac_engine.check_resource_permission(principal, action, resource_type, db)
            return Depends(_dep)
    else:
        def gate(action: str):  # noqa: ARG001 — open router (no principal source given)
            async def _noop():
                return None
            return Depends(_noop)
    return gate


def _principal(get_principal):
    """The acting principal, for the handlers that call the change hooks. Always a
    dependency, never a bare default: FastAPI reads a `dict` parameter with a
    plain default as a REQUEST BODY, which would quietly give DELETE a body.
    Without a principal source (the open router) the dependency yields None,
    and a hook that records "who" records nobody — the truth in that setup."""
    async def _no_principal() -> None:
        return None

    return Depends(get_principal if get_principal is not None else _no_principal)


async def _one(db: AsyncSession, model, row_id: uuid.UUID, missing: str):
    """The row with this id, or a 404 that says what was not found."""
    obj = (await db.execute(select(model).where(model.id == row_id))).scalar_one_or_none()
    if obj is None:
        raise HTTPException(status_code=404, detail=missing)
    return obj


# ---------------------------------------------------------------- roles

async def _create_role(m: _Mounting, db: AsyncSession, body: RoleCreate) -> dict:
    Role = m.Role
    if (await db.execute(select(Role).where(Role.name == body.name))).scalar_one_or_none():
        raise HTTPException(status_code=409, detail="Role already exists")
    max_order = (await db.execute(select(Role.sort_order).order_by(Role.sort_order.desc()).limit(1))).scalar()
    role = Role(
        name=body.name,
        label=body.label,
        description=body.description,
        active=True,
        sort_order=(max_order or 0) + 1,
    )
    db.add(role)
    await db.flush()
    fanned = await fan_out_role(
        db,
        body.name,
        resource_permission_model=m.ResourcePermission,
        resource_types=m.all_resource_types,
        attr_permission_model=m.AttrPermission,
        attribute_model=m.RbacAttribute,
    )
    await db.commit()
    await db.refresh(role)
    return {**_role_out(role), "fanned_out": fanned}


async def _update_role(m: _Mounting, db: AsyncSession, name: str, body: RoleUpdate) -> dict:
    role = (await db.execute(select(m.Role).where(m.Role.name == name))).scalar_one_or_none()
    if role is None:
        raise HTTPException(status_code=404, detail="Role not found")
    changes = body.model_dump(exclude_none=True)
    if m.validate_role_update is not None:
        # May raise: the service decides which changes are legal for it.
        await m.validate_role_update(role, changes, db)
    for field, value in changes.items():
        setattr(role, field, value)
    await db.commit()
    await db.refresh(role)
    return _role_out(role)


def _roles_router(m: _Mounting) -> APIRouter:
    router = APIRouter()
    get_db, Role = m.get_db, m.Role

    @router.get("/roles")
    async def list_roles(db: AsyncSession = Depends(get_db)):
        result = await db.execute(select(Role).order_by(Role.sort_order, Role.name))
        return [_role_out(r) for r in result.scalars().all()]

    @router.post("/roles", status_code=201, dependencies=[m.gate("create")])
    async def create_role(body: RoleCreate, db: AsyncSession = Depends(get_db)):
        return await _create_role(m, db, body)

    @router.patch("/roles/{name}", dependencies=[m.gate("update")])
    async def update_role(name: str, body: RoleUpdate, db: AsyncSession = Depends(get_db)):
        return await _update_role(m, db, name, body)

    return router


# ----------------------------------------------------------- attributes

async def _register_attribute(m: _Mounting, db: AsyncSession, body: AttributeCreate) -> dict:
    """Register an attribute by hand; a retired one of that name is restored instead."""
    RbacAttribute = m.RbacAttribute
    if body.entity_type not in m.entity_types:
        raise HTTPException(
            status_code=422,
            detail=f"unknown entity_type — expected one of {', '.join(m.entity_types)}",
        )
    exists = (
        await db.execute(
            select(RbacAttribute).where(
                RbacAttribute.entity_type == body.entity_type,
                RbacAttribute.attr_key == body.attr_key,
            )
        )
    ).scalar_one_or_none()
    if exists is not None and exists.removed_at is not None:
        # registering a retired key by hand is a restore, not a conflict
        exists.removed_at = None
        if body.description:
            exists.description = body.description
        inserted = await m.fan_out(db, body.entity_type, body.attr_key)
        await db.commit()
        await db.refresh(exists)
        return {**_attribute_out(exists), "permission_rows": inserted, "restored": True}
    if exists is not None:
        raise HTTPException(
            status_code=409, detail=f"Attribute already registered ({exists.origin})"
        )
    attr = RbacAttribute(
        entity_type=body.entity_type,
        attr_key=body.attr_key,
        origin=ATTR_ORIGIN_MANUAL,
        description=body.description,
    )
    db.add(attr)
    await db.flush()
    inserted = await m.fan_out(db, body.entity_type, body.attr_key)
    await db.commit()
    await db.refresh(attr)
    return {**_attribute_out(attr), "permission_rows": inserted}


async def _restore_attribute(m: _Mounting, db: AsyncSession, attribute_id: uuid.UUID) -> dict:
    attr = await _one(db, m.RbacAttribute, attribute_id, "Attribute not found")
    attr.removed_at = None
    await db.flush()
    inserted = await m.fan_out(db, attr.entity_type, attr.attr_key)
    await db.commit()
    await db.refresh(attr)
    return {**_attribute_out(attr), "permission_rows": inserted}


async def _sync_attrs(m: _Mounting, db: AsyncSession) -> dict:
    RbacAttribute = m.RbacAttribute
    rows = (
        await db.execute(
            select(RbacAttribute.entity_type, RbacAttribute.attr_key, RbacAttribute.removed_at)
        )
    ).all()
    registered_pairs = {(et, ak) for et, ak, removed in rows if removed is None}
    retired_pairs = {(et, ak) for et, ak, removed in rows if removed is not None}
    discovered = 0
    retired_in_data = 0
    new_pairs: list[tuple[str, str]] = []
    for entity_type, sql in m.attr_keys_sql.items():
        keys = [k for (k,) in (await db.execute(sql)).all()]
        discovered += len(keys)
        for key in keys:
            if (entity_type, key) in retired_pairs:
                retired_in_data += 1
                continue
            if (entity_type, key) not in registered_pairs:
                db.add(
                    RbacAttribute(
                        entity_type=entity_type, attr_key=key, origin=ATTR_ORIGIN_DISCOVERED
                    )
                )
                new_pairs.append((entity_type, key))
    if new_pairs:
        await db.flush()

    # fan out every registered attribute (new *and* old — a role may have been added)
    all_pairs = registered_pairs | set(new_pairs)
    inserted = 0
    for entity_type, key in sorted(all_pairs):
        inserted += await m.fan_out(db, entity_type, key)
    if new_pairs or inserted:
        await db.commit()
    return {
        "discovered": discovered,
        "registered": len(new_pairs),
        "inserted": inserted,
        "retired_in_data": retired_in_data,
    }


def _add_attribute_routes(router: APIRouter, m: _Mounting) -> None:
    get_db, RbacAttribute = m.get_db, m.RbacAttribute

    @router.get("/attributes", dependencies=[m.gate("read")])
    async def list_attributes(
        entity_type: str | None = None,
        include_removed: bool = False,
        db: AsyncSession = Depends(get_db),
    ):
        q = select(RbacAttribute)
        if entity_type:
            q = q.where(RbacAttribute.entity_type == entity_type)
        if not include_removed:
            q = q.where(RbacAttribute.removed_at.is_(None))
        result = await db.execute(q.order_by(RbacAttribute.entity_type, RbacAttribute.attr_key))
        return [_attribute_out(a) for a in result.scalars().all()]

    @router.post("/attributes", status_code=201, dependencies=[m.gate("create")])
    async def create_attribute(body: AttributeCreate, db: AsyncSession = Depends(get_db)):
        return await _register_attribute(m, db, body)

    @router.delete("/attributes/{attribute_id}", status_code=204, dependencies=[m.gate("delete")])
    async def retire_attribute(attribute_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
        """RETIRE an attribute — a soft delete, any origin. Its permission rows stay
        (restore brings them back untouched); while retired the engine ignores them
        and sync skips the key. Idempotent."""
        attr = await _one(db, RbacAttribute, attribute_id, "Attribute not found")
        if attr.removed_at is None:
            attr.removed_at = datetime.now(UTC)
            await db.commit()

    @router.post("/attributes/{attribute_id}/restore", dependencies=[m.gate("update")])
    async def restore_attribute(attribute_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
        """Undo a retire. Fans out any permission row a role added meanwhile lacks."""
        return await _restore_attribute(m, db, attribute_id)

    @router.post("/sync-attrs", dependencies=[m.gate("create")])
    async def sync_attrs(db: AsyncSession = Depends(get_db)):
        """Discover attribute keys from stored data, register the new ones, and fan
        out permission rows. Never deletes — manual registrations are untouched.
        A RETIRED key is skipped even if it is still in the data: the admin said
        so, and the response counts those so they can tell."""
        return await _sync_attrs(m, db)


# ------------------------------------------------------- the two grids

def _add_attribute_permission_routes(router: APIRouter, m: _Mounting) -> None:
    get_db, AttrPermission = m.get_db, m.AttrPermission

    @router.get("/permissions", dependencies=[m.gate("read")])
    async def list_permissions(entity_type: str | None = None, db: AsyncSession = Depends(get_db)):
        q = select(AttrPermission)
        if entity_type:
            q = q.where(AttrPermission.entity_type == entity_type)
        result = await db.execute(
            q.order_by(AttrPermission.entity_type, AttrPermission.attr_key, AttrPermission.role_name)
        )
        return [_perm_out(p) for p in result.scalars().all()]

    @router.patch("/permissions/{permission_id}", dependencies=[m.gate("update")])
    async def update_permission(
        permission_id: uuid.UUID,
        body: AttrPermissionUpdate,
        db: AsyncSession = Depends(get_db),
    ):
        obj = await _one(db, AttrPermission, permission_id, "Permission not found")
        if body.can_read is not None:
            obj.can_read = body.can_read
        if body.can_write is not None:
            obj.can_write = body.can_write
        await db.commit()
        await db.refresh(obj)
        return _perm_out(obj)


def _add_resource_permission_routes(router: APIRouter, m: _Mounting) -> None:
    get_db, ResourcePermission = m.get_db, m.ResourcePermission

    @router.get("/resource-permissions", dependencies=[m.gate("read")])
    async def list_resource_permissions(
        resource_type: str | None = None, db: AsyncSession = Depends(get_db)
    ):
        q = select(ResourcePermission)
        if resource_type:
            q = q.where(ResourcePermission.resource_type == resource_type)
        result = await db.execute(
            q.order_by(ResourcePermission.resource_type, ResourcePermission.role_name)
        )
        return [_res_perm_out(p) for p in result.scalars().all()]

    @router.patch("/resource-permissions/{permission_id}", dependencies=[m.gate("update")])
    async def update_resource_permission(
        permission_id: uuid.UUID,
        body: ResourcePermissionUpdate,
        db: AsyncSession = Depends(get_db),
    ):
        obj = await _one(db, ResourcePermission, permission_id, "Resource permission not found")
        for field, value in body.model_dump(exclude_none=True).items():
            setattr(obj, field, value)
        await db.commit()
        await db.refresh(obj)
        return _res_perm_out(obj)


# --------------------------------------------------- organisation roles

async def _organisation_roles(m: _Mounting, db: AsyncSession) -> list[dict]:
    OrganisationRole, organisation_model = m.OrganisationRole, m.organisation_model
    result = await db.execute(
        select(OrganisationRole).order_by(
            OrganisationRole.organisation_id, OrganisationRole.role_name
        )
    )
    assignments = result.scalars().all()

    info_by_id: dict[uuid.UUID, tuple[str, str | None]] = {}
    if organisation_model is not None and assignments:
        org_ids = list({a.organisation_id for a in assignments})
        orgs_result = await db.execute(
            select(organisation_model).where(organisation_model.id.in_(org_ids))
        )
        info_by_id = {
            org.id: (org.name, (org.attrs or {}).get("gln"))
            for org in orgs_result.scalars().all()
        }

    return [
        {
            "id": str(a.id),
            "organisation_id": str(a.organisation_id),
            "organisation_name": info_by_id.get(a.organisation_id, (None, None))[0],
            "organisation_gln": info_by_id.get(a.organisation_id, (None, None))[1],
            "role_name": a.role_name,
        }
        for a in assignments
    ]


async def _grant_role(m: _Mounting, db: AsyncSession, body: OrganisationRoleCreate, principal: dict | None) -> dict:
    role = (await db.execute(select(m.Role).where(m.Role.name == body.role_name))).scalar_one_or_none()
    if role is None or not role.active:
        raise HTTPException(status_code=422, detail="Unknown or inactive role")
    if m.validate_organisation_role is not None:
        # May raise: the service decides which assignments are legal for it
        # (identity refuses an operating role on the platform organisation).
        await m.validate_organisation_role(body.organisation_id, body.role_name, db)
    obj = m.OrganisationRole(organisation_id=body.organisation_id, role_name=body.role_name)
    db.add(obj)
    if m.on_organisation_role_change is not None:
        # Inside this transaction, before the commit — a trail written here
        # cannot end up describing a grant that was rolled back.
        await m.on_organisation_role_change(db, "granted", obj, principal)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=409,
            detail="This organisation already has that role, or it does not exist",
        )
    await db.refresh(obj)
    return {
        "id": str(obj.id),
        "organisation_id": str(obj.organisation_id),
        "role_name": obj.role_name,
    }


async def _revoke_role(m: _Mounting, db: AsyncSession, assignment_id: uuid.UUID, principal: dict | None) -> None:
    obj = await _one(db, m.OrganisationRole, assignment_id, "Assignment not found")
    if m.validate_organisation_role_removal is not None:
        # May raise — and before the trail is written, so a refusal leaves
        # no record of a revocation that never happened.
        await m.validate_organisation_role_removal(obj, db)
    if m.on_organisation_role_change is not None:
        # Before the delete: afterwards the row is gone and the trail could
        # only say that *something* was revoked.
        await m.on_organisation_role_change(db, "revoked", obj, principal)
    await db.delete(obj)
    await db.commit()


def _organisation_roles_router(m: _Mounting) -> APIRouter:
    router = APIRouter()
    get_db, _PRINCIPAL = m.get_db, m.principal

    @router.get("/organisation-roles")
    async def list_organisation_roles(db: AsyncSession = Depends(get_db)):
        return await _organisation_roles(m, db)

    @router.post("/organisation-roles", status_code=201, dependencies=[m.gate("create")])
    async def create_organisation_role(
        body: OrganisationRoleCreate,
        db: AsyncSession = Depends(get_db),
        principal: dict | None = _PRINCIPAL,
    ):
        return await _grant_role(m, db, body, principal)

    @router.delete("/organisation-roles/{assignment_id}", status_code=204, dependencies=[m.gate("delete")])
    async def delete_organisation_role(
        assignment_id: uuid.UUID,
        db: AsyncSession = Depends(get_db),
        principal: dict | None = _PRINCIPAL,
    ):
        await _revoke_role(m, db, assignment_id, principal)

    return router


# ------------------------------------------------------------------ router

def make_rbac_router(
    *,
    get_db,
    role_model,
    attr_permission_model,
    attribute_model,
    organisation_role_model,
    resource_permission_model,
    resource_tables: dict[str, type],
    resource_types: list[str] | None = None,
    organisation_model=None,
    prefix: str = "/admin/rbac",
    get_principal=None,
    rbac_engine=None,
    resource_type: str = "rbac",
    include_roles: bool = True,
    include_organisation_roles: bool = True,
    validate_organisation_role=None,
    validate_organisation_role_removal=None,
    validate_role_update=None,
    on_organisation_role_change=None,
) -> APIRouter:
    """
    resource_tables: entity_type → ORM model whose ``attrs`` bag is scanned by sync;
                     its keys are the entity types attributes can be registered for.
    resource_types:  every resource type the resource gate knows (superset of the
                     entity types — e.g. entities without an attrs bag). A new role
                     is fanned out over these. Defaults to ``resource_tables`` keys.
    include_roles / include_organisation_roles:
                     mount the ``/roles`` and ``/organisation-roles`` endpoints.
                     False for a service that has no such table — since
                     m-dpp-identity, that is both apps.
    validate_organisation_role(organisation_id, role_name, db):
                     async hook called before an assignment is created. Raise an
                     HTTPException to refuse it.
    validate_organisation_role_removal(assignment, db):
                     async hook called before an assignment is revoked. Raise to
                     refuse it — identity keeps the platform organisation's
                     governing roles, or nobody could administer the installation.
    validate_role_update(role, changes, db):
                     async hook called before a role is changed; ``changes`` is the
                     dict of fields actually being set. Raise to refuse — identity
                     refuses deactivating a governing role for the same reason.
    on_organisation_role_change(db, action, assignment, principal):
                     called with ``action`` ``"granted"`` or ``"revoked"``, inside
                     the SAME transaction as the change, before the commit — so a
                     trail written here cannot disagree with the rows.
    """
    entity_types = sorted(resource_tables.keys())
    m = _Mounting(
        get_db=get_db,
        Role=role_model,
        AttrPermission=attr_permission_model,
        RbacAttribute=attribute_model,
        OrganisationRole=organisation_role_model,
        ResourcePermission=resource_permission_model,
        organisation_model=organisation_model,
        entity_types=entity_types,
        all_resource_types=sorted(set(resource_types or []) | set(entity_types)),
        attr_keys_sql={et: _attr_keys_sql(model.__tablename__) for et, model in resource_tables.items()},
        gate=_gate(get_db, get_principal, rbac_engine, resource_type),
        principal=_principal(get_principal),
        validate_organisation_role=validate_organisation_role,
        validate_organisation_role_removal=validate_organisation_role_removal,
        validate_role_update=validate_role_update,
        on_organisation_role_change=on_organisation_role_change,
    )

    router = APIRouter(prefix=prefix, tags=["admin-rbac"])

    @router.get("/entity-types")
    async def list_entity_types():
        return entity_types

    _add_attribute_routes(router, m)
    _add_attribute_permission_routes(router, m)
    _add_resource_permission_routes(router, m)

    # Roles and organisation-role assignments are mounted on sub-routers so a
    # service without those tables can leave them out entirely — see the
    # `include_*` arguments.
    if include_roles:
        router.include_router(_roles_router(m))
    if include_organisation_roles:
        router.include_router(_organisation_roles_router(m))

    return router
