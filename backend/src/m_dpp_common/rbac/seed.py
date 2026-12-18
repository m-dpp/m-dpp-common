"""Role seed data + idempotent seeding and fan-out helpers.

Roles are **data**: the list below is only the initial seed (JRC five-tier, plus
the two the project needs). New roles are created at runtime through the admin
API and get the same fan-out as seeded ones.

Fan-out keeps the permission grid complete: every (role × resource_type) has a
resource row and every (role × registered attribute) has an attribute row, so a
new role never lands in the "no row = allow" gap of the dev posture.

**A service without a `roles` table** — which, since m-dpp-identity, is both apps
— passes ``role_model=None`` and gets the role NAMES from this module's seed list
instead. Its matrices still cover every role; it simply does not own the role
records. A role added at runtime in identity will not appear in an app's matrix
until that app is reseeded, and until then the dev posture's "no row = allow"
applies to it. That is a real gap, and the honest place to close it is a sync,
not a second copy of the table.
"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from m_dpp_common import roles as role_names

# each role: its name, its label, its description
JRC_ROLES: list[tuple[str, str, str]] = [
    (role_names.PUBLIC, "Public", "Public access — read-only, restricted attributes"),
    (role_names.END_USER_PROFESSIONAL, "End User Professional", "End-user professional (e.g. retailer, stylist)"),
    (role_names.RECYCLER, "Recycler", "End-of-life operator / recycler"),
    (role_names.SUPPLY_CHAIN_PROFESSIONAL, "Supply Chain Pro", "Supply chain professional — full read/write"),
    (role_names.AUTHORITY, "Authority", "Regulatory authority — full read access"),
    (role_names.ECONOMIC_OPERATOR, "Economic Operator", "Economic operator — full read/write"),
    (role_names.LABORATORY, "Laboratory", "Laboratory (e.g. CoE HAN BioCentre)"),
    # ONE level of platform administration. `platform_admin` governs the
    # installation: role records, RBAC permission matrices, the fibre taxonomy,
    # organisations, identities and memberships, owner transfer. Cross-tenant,
    # outside any tenant. A tenant never holds it — an operator must never be
    # able to widen what `public` can see of its own data.
    #
    # Below it there is only `org_admin`, which is not a role at all but a flag
    # on a membership: it administers ONE organisation's record and members.
    #
    # There used to be a second role, `administrator` ("operates the
    # installation, reads the rules but cannot rewrite them"). It was always
    # held together with `platform_admin`, by the same organisation, so nobody
    # ever met it as a separate thing — see RETIRED_ROLES below.
    (
        role_names.PLATFORM_ADMIN,
        "Platform Admin",
        "Governs this installation: roles, access rules, the fibre taxonomy, organisations, identities and memberships",
    ),
]

#: Roles this library once seeded and no longer defines: retired → the role
#: whose permission rows absorb its grants (see :func:`retire_roles`).
#:
#: `administrator` → `platform_admin`: the platform organisation held both, and
#: permissions are a union over an organisation's roles, so some of what a
#: platform administrator could do came from the `administrator` row (writing a
#: fibre node's `description`, say). Folding the grants keeps that organisation's
#: effective access exactly what it was.
RETIRED_ROLES: dict[str, str] = {"administrator": role_names.PLATFORM_ADMIN}

# Safe defaults for a role the service's policy does not mention (e.g. one created
# at runtime): may see, may not change. Tighten/loosen in the dashboard.
NEW_ROLE_RESOURCE_DEFAULTS: dict = dict(
    can_list=True, can_read=True, can_create=False, can_update=False, can_delete=False
)
NEW_ROLE_ATTR_DEFAULTS: dict = dict(can_read=True, can_write=False)


def _defaults_for(res_defaults: dict | None, resource_type: str) -> dict:
    """Resolve a role's resource defaults for one resource type.

    ``res_defaults`` is either a flat permission dict applied to every resource type
    (``{"can_list": True, ...}``) or a nested one keyed by resource type with an
    optional ``"*"`` fallback (``{"products": {...}, "rbac": {...}, "*": {...}}``).
    """
    if not res_defaults:
        return NEW_ROLE_RESOURCE_DEFAULTS
    nested = all(isinstance(v, dict) for v in res_defaults.values())
    if not nested:
        return res_defaults
    return res_defaults.get(resource_type) or res_defaults.get("*") or NEW_ROLE_RESOURCE_DEFAULTS


def _unpack_role(entry) -> tuple[str, str | None, str]:
    """Accept (name, description) — the v0.6 shape — or (name, label, description)."""
    if len(entry) == 2:
        name, description = entry
        return name, None, description
    name, label, description = entry
    return name, label, description


async def fan_out_role(
    db: AsyncSession,
    role_name: str,
    *,
    resource_permission_model,
    resource_types: list[str],
    resource_defaults: dict | None = None,
    attr_permission_model=None,
    attribute_model=None,
    attr_defaults: dict | None = None,
) -> dict:
    """Add the missing permission rows for one role. Does not commit."""
    Res = resource_permission_model
    existing = {
        rt
        for (rt,) in (
            await db.execute(select(Res.resource_type).where(Res.role_name == role_name))
        ).all()
    }
    added_res = 0
    for resource_type in resource_types:
        if resource_type not in existing:
            db.add(Res(role_name=role_name, resource_type=resource_type, **_defaults_for(resource_defaults, resource_type)))
            added_res += 1

    added_attr = 0
    if attr_permission_model is not None and attribute_model is not None:
        Attr, Reg = attr_permission_model, attribute_model
        a_defaults = attr_defaults or NEW_ROLE_ATTR_DEFAULTS
        # retired attributes are left alone: a row for a new role would only be
        # ignored by the engine, and would resurrect the key's grid on restore
        registered = (
            await db.execute(
                select(Reg.entity_type, Reg.attr_key).where(Reg.removed_at.is_(None))
            )
        ).all()
        have = {
            (et, ak)
            for et, ak in (
                await db.execute(
                    select(Attr.entity_type, Attr.attr_key).where(Attr.role_name == role_name)
                )
            ).all()
        }
        for entity_type, attr_key in registered:
            if (entity_type, attr_key) not in have:
                db.add(
                    Attr(
                        entity_type=entity_type,
                        attr_key=attr_key,
                        role_name=role_name,
                        **a_defaults,
                    )
                )
                added_attr += 1
    return {"resource_rows": added_res, "attr_rows": added_attr}


async def fan_out_attribute(
    db: AsyncSession,
    entity_type: str,
    attr_key: str,
    *,
    role_model=None,
    role_names: list[str] | None = None,
    attr_permission_model,
    attr_defaults: dict | None = None,
) -> int:
    """Add the missing (attribute × role) rows for one registered attribute. Does not commit.

    Give ``role_model`` (a service that owns the roles table) or ``role_names``
    (one that does not); without either, the seed list is used.
    """
    Attr = attr_permission_model
    a_defaults = attr_defaults or NEW_ROLE_ATTR_DEFAULTS
    if role_names is None:
        role_names = (
            [n for (n,) in (await db.execute(select(role_model.name))).all()]
            if role_model is not None
            else [_unpack_role(entry)[0] for entry in JRC_ROLES]
        )
    have = {
        rn
        for (rn,) in (
            await db.execute(
                select(Attr.role_name).where(
                    Attr.entity_type == entity_type, Attr.attr_key == attr_key
                )
            )
        ).all()
    }
    added = 0
    for role_name in role_names:
        if role_name not in have:
            db.add(
                Attr(entity_type=entity_type, attr_key=attr_key, role_name=role_name, **a_defaults)
            )
            added += 1
    return added


async def seed_rbac(
    db: AsyncSession,
    *,
    role_model=None,
    resource_permission_model,
    resource_types: list[str],
    resource_defaults: dict[str, dict],
    roles: list[tuple] = JRC_ROLES,
    attr_permission_model=None,
    attribute_model=None,
) -> None:
    """Insert any missing roles, then fan out permission rows for *every* stored role
    (seeded or created at runtime). Idempotent; commits once.

    ``resource_defaults`` maps role name → permissions, where the permissions are a
    flat dict (same for every resource type) or a dict keyed by resource type with
    an optional ``"*"`` fallback — see :func:`_defaults_for`.

    ``role_model=None`` means this service does not own the roles table (both apps,
    since m-dpp-identity): no role records are written, and the matrices are fanned
    out over the names in ``roles``."""
    if role_model is not None:
        for position, entry in enumerate(roles):
            name, label, description = _unpack_role(entry)
            existing = await db.execute(select(role_model).where(role_model.name == name))
            if existing.scalar_one_or_none() is None:
                db.add(
                    role_model(
                        name=name, label=label, description=description, sort_order=position
                    )
                )
        await db.flush()
        all_roles = [n for (n,) in (await db.execute(select(role_model.name))).all()]
    else:
        all_roles = [_unpack_role(entry)[0] for entry in roles]

    for role_name in all_roles:
        await fan_out_role(
            db,
            role_name,
            resource_permission_model=resource_permission_model,
            resource_types=resource_types,
            resource_defaults=resource_defaults.get(role_name),
            attr_permission_model=attr_permission_model,
            attribute_model=attribute_model,
        )

    await db.commit()


_RESOURCE_FLAGS = ("can_list", "can_read", "can_create", "can_update", "can_delete")
_ATTR_FLAGS = ("can_read", "can_write")


async def retire_roles(
    db: AsyncSession,
    *,
    resource_permission_model,
    attr_permission_model=None,
    role_model=None,
    organisation_role_model=None,
    retired: dict[str, str] | None = None,
) -> dict:
    """Remove every trace of a retired role from one service's tables. Commits.

    Run at boot, before :func:`seed_rbac`. A role is data, so dropping it from
    ``JRC_ROLES`` does nothing to an installation that already has its rows —
    the pilot keeps its data across upgrades, and a role nobody defines any more
    would stay in the matrices and on the organisations that hold it.

    For each ``retired → successor`` pair:

    * **grants are folded first**: wherever the retired role's permission row
      allows something, the successor's row for the same resource type or
      attribute is set to allow it too. Nothing is ever narrowed.
    * the retired role's permission rows are deleted;
    * with ``organisation_role_model`` (m-dpp-identity), its assignments are
      deleted. **An organisation is NOT given the successor in exchange** — that
      would be an escalation nobody asked for. An organisation that held only
      the retired role is left with whatever else it holds;
    * with ``role_model`` (m-dpp-identity), the role record itself is deleted.

    Idempotent: once nothing names the retired role, every statement matches no
    rows. Returns counts, so the caller can log what an upgrade actually did.
    """
    Res, Attr = resource_permission_model, attr_permission_model
    pairs = RETIRED_ROLES if retired is None else retired
    out = {"folded": 0, "permission_rows": 0, "assignments": 0, "roles": 0}

    for old, new in pairs.items():
        # ---- resource gate -------------------------------------------------
        old_res = (await db.execute(select(Res).where(Res.role_name == old))).scalars().all()
        new_res = {
            r.resource_type: r
            for r in (await db.execute(select(Res).where(Res.role_name == new))).scalars().all()
        }
        for row in old_res:
            target = new_res.get(row.resource_type)
            if target is not None:
                for flag in _RESOURCE_FLAGS:
                    if getattr(row, flag) and not getattr(target, flag):
                        setattr(target, flag, True)
                        out["folded"] += 1
            await db.delete(row)
            out["permission_rows"] += 1

        # ---- attribute filter ----------------------------------------------
        if Attr is not None:
            old_attr = (await db.execute(select(Attr).where(Attr.role_name == old))).scalars().all()
            new_attr = {
                (r.entity_type, r.attr_key): r
                for r in (await db.execute(select(Attr).where(Attr.role_name == new))).scalars().all()
            }
            for row in old_attr:
                target = new_attr.get((row.entity_type, row.attr_key))
                if target is not None:
                    for flag in _ATTR_FLAGS:
                        if getattr(row, flag) and not getattr(target, flag):
                            setattr(target, flag, True)
                            out["folded"] += 1
                await db.delete(row)
                out["permission_rows"] += 1

        # ---- who holds it, and the role itself (identity only) --------------
        if organisation_role_model is not None:
            OrgRole = organisation_role_model
            for row in (
                await db.execute(select(OrgRole).where(OrgRole.role_name == old))
            ).scalars().all():
                await db.delete(row)
                out["assignments"] += 1
        # flushed before the role goes, so the rows above are gone by then
        # whether or not the database would have cascaded them
        await db.flush()
        if role_model is not None:
            role = (
                await db.execute(select(role_model).where(role_model.name == old))
            ).scalar_one_or_none()
            if role is not None:
                await db.delete(role)
                out["roles"] += 1

    await db.commit()
    return out
