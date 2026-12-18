"""The `/admin/rbac` router end to end: each endpoint against a real database.

Needs PostgreSQL (attribute discovery reads JSONB), so these tests run only
where `TEST_DATABASE_URL` names one, e.g.

    docker run -d --rm -e POSTGRES_PASSWORD=test -p 55432:5432 postgres:16-alpine
    TEST_DATABASE_URL=postgresql+asyncpg://postgres:test@localhost:55432/postgres pytest

The database is emptied before every test: never point this at one that matters.
"""

import os
import uuid

import pytest
from fastapi import FastAPI, HTTPException
from httpx import ASGITransport, AsyncClient
from sqlalchemy import String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.pool import NullPool

from m_dpp_common.rbac import (
    AttrPermissionMixin,
    OrganisationRoleMixin,
    RbacAttributeMixin,
    ResourcePermissionMixin,
    RoleMixin,
    make_rbac_router,
)

URL = os.getenv("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="needs TEST_DATABASE_URL (a PostgreSQL that may be emptied)")

NONE = "00000000-0000-4000-8000-000000000000"


class Base(DeclarativeBase):
    pass


class Role(RoleMixin, Base):
    pass


class RbacAttribute(RbacAttributeMixin, Base):
    pass


class AttrPermission(AttrPermissionMixin, Base):
    pass


class OrganisationRole(OrganisationRoleMixin, Base):
    pass


class ResourcePermission(ResourcePermissionMixin, Base):
    pass


class Organisation(Base):
    __tablename__ = "organisations"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String)
    attrs: Mapped[dict | None] = mapped_column(JSONB, nullable=True)


class Thing(Base):
    __tablename__ = "things"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    attrs: Mapped[dict | None] = mapped_column(JSONB, nullable=True)


class _Gate:
    """Stands in for the engine: lets `allowed` actions through, and notes what was asked."""

    def __init__(self):
        self.allowed, self.asked = {"read", "create", "update", "delete"}, []

    async def check_resource_permission(self, principal, action, resource_type, db):
        self.asked.append((action, resource_type))
        if action not in self.allowed:
            raise HTTPException(status_code=403, detail=f"may not {action} {resource_type}")


class _Hooks:
    """The service's side of role assignment: may refuse, and is told what happened."""

    def __init__(self):
        self.refuse_grant = self.refuse_removal = self.refuse_update = False
        self.seen: list = []

    async def validate_grant(self, organisation_id, role_name, db):
        self.seen.append(("validate grant", role_name))
        if self.refuse_grant:
            raise HTTPException(status_code=422, detail="not on this organisation")

    async def validate_removal(self, assignment, db):
        self.seen.append(("validate removal", assignment.role_name))
        if self.refuse_removal:
            raise HTTPException(status_code=409, detail="that role must stay")

    async def validate_update(self, role, changes, db):
        self.seen.append(("validate update", role.name, changes))
        if self.refuse_update:
            raise HTTPException(status_code=409, detail="that role is not changed")

    async def changed(self, db, action, assignment, principal):
        self.seen.append((action, assignment.role_name, principal["subject"]))


@pytest.fixture
async def stack():
    """A database with two roles, one organisation and three things, and the router on it."""
    engine = create_async_engine(URL, poolclass=NullPool)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    org = Organisation(name="Acme", attrs={"gln": "8712345000004"})
    async with sessions() as db:
        db.add_all([Role(name="reader", label="Reader", sort_order=1), Role(name="writer", sort_order=2), org])
        db.add_all([Thing(attrs={"colour": "red", "size": 3}), Thing(attrs={"colour": "blue"}), Thing(attrs=None)])
        await db.commit()

    async def get_db():
        async with sessions() as db:
            yield db

    gate, hooks = _Gate(), _Hooks()
    app = FastAPI()
    app.include_router(make_rbac_router(
        get_db=get_db, role_model=Role, attr_permission_model=AttrPermission, attribute_model=RbacAttribute,
        organisation_role_model=OrganisationRole, resource_permission_model=ResourcePermission,
        resource_tables={"things": Thing}, resource_types=["things", "rbac"], organisation_model=Organisation,
        get_principal=lambda: {"subject": "ann"}, rbac_engine=gate,
        validate_organisation_role=hooks.validate_grant, validate_organisation_role_removal=hooks.validate_removal,
        validate_role_update=hooks.validate_update, on_organisation_role_change=hooks.changed,
    ))
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t/admin/rbac") as http:
        yield http, gate, hooks, str(org.id)
    await engine.dispose()


async def _ok(response, status=200):
    assert response.status_code == status, response.text
    return response.json() if response.content else None


# ── reference ───────────────────────────────────────────────────────────

async def test_entity_types_are_the_tables_given(stack):
    http, gate, _, _ = stack
    assert await _ok(await http.get("/entity-types")) == ["things"]
    assert gate.asked == [], "a reference read asks no gate"


# ── roles ───────────────────────────────────────────────────────────────

async def test_roles_are_listed_in_their_order_with_a_label_to_show(stack):
    http, gate, _, _ = stack
    assert await _ok(await http.get("/roles")) == [
        {"name": "reader", "label": "Reader", "description": "", "active": True, "sort_order": 1},
        {"name": "writer", "label": "writer", "description": "", "active": True, "sort_order": 2},
    ]
    assert gate.asked == []


async def test_a_new_role_goes_last_and_gets_its_permission_rows(stack):
    http, gate, _, _ = stack
    await _ok(await http.post("/attributes", json={"entity_type": "things", "attr_key": "colour"}), 201)
    made = await _ok(await http.post("/roles", json={"name": "auditor", "description": "looks"}), 201)
    assert {k: made[k] for k in ("name", "label", "description", "active", "sort_order")} == {
        "name": "auditor", "label": "auditor", "description": "looks", "active": True, "sort_order": 3}
    assert made["fanned_out"] == {"resource_rows": 2, "attr_rows": 1}
    assert [(p["resource_type"], p["role_name"]) for p in await _ok(await http.get("/resource-permissions"))] == [
        ("rbac", "auditor"), ("things", "auditor")]
    assert ("create", "rbac") in gate.asked

    assert (await http.post("/roles", json={"name": "auditor"})).status_code == 409
    assert (await http.post("/roles", json={"name": "Not A Slug"})).status_code == 422


async def test_a_role_is_changed_field_by_field_and_the_service_may_refuse(stack):
    http, _, hooks, _ = stack
    changed = await _ok(await http.patch("/roles/writer", json={"label": "Writer", "active": False}))
    assert (changed["label"], changed["active"], changed["description"]) == ("Writer", False, "")
    assert hooks.seen == [("validate update", "writer", {"label": "Writer", "active": False})]
    assert (await _ok(await http.patch("/roles/writer", json={})))["label"] == "Writer"

    hooks.refuse_update = True
    assert (await http.patch("/roles/writer", json={"active": True})).status_code == 409
    assert (await _ok(await http.get("/roles")))[1]["active"] is False, "a refused change changes nothing"
    assert (await http.patch("/roles/nobody", json={"label": "x"})).status_code == 404


# ── attributes ──────────────────────────────────────────────────────────

async def test_an_attribute_registered_by_hand_gets_a_row_per_role(stack):
    http, _, _, _ = stack
    made = await _ok(await http.post("/attributes", json={"entity_type": "things", "attr_key": " weight ", "description": "kg"}), 201)
    assert {k: v for k, v in made.items() if k != "id"} == {
        "entity_type": "things", "attr_key": "weight", "origin": "manual", "description": "kg",
        "removed_at": None, "permission_rows": 2}
    assert [(p["attr_key"], p["role_name"], p["can_read"], p["can_write"]) for p in await _ok(await http.get("/permissions"))] == [
        ("weight", "reader", True, False), ("weight", "writer", True, False)]

    again = await http.post("/attributes", json={"entity_type": "things", "attr_key": "weight"})
    assert (again.status_code, again.json()["detail"]) == (409, "Attribute already registered (manual)")
    unknown = await http.post("/attributes", json={"entity_type": "nothing", "attr_key": "x"})
    assert (unknown.status_code, unknown.json()["detail"]) == (422, "unknown entity_type — expected one of things")
    assert (await http.post("/attributes", json={"entity_type": "things", "attr_key": "has space"})).status_code == 422


async def test_a_retired_attribute_is_hidden_kept_and_comes_back_as_it_was(stack):
    http, _, _, _ = stack
    made = await _ok(await http.post("/attributes", json={"entity_type": "things", "attr_key": "weight", "description": "kg"}), 201)
    row = (await _ok(await http.get("/permissions")))[0]
    await _ok(await http.patch(f"/permissions/{row['id']}", json={"can_write": True}))

    await _ok(await http.delete(f"/attributes/{made['id']}"), 204)
    await _ok(await http.delete(f"/attributes/{made['id']}"), 204)  # again: nothing more happens
    assert await _ok(await http.get("/attributes")) == []
    assert await _ok(await http.get("/attributes", params={"entity_type": "things"})) == []
    hidden = await _ok(await http.get("/attributes", params={"include_removed": "true"}))
    assert len(hidden) == 1 and hidden[0]["removed_at"] is not None
    assert len(await _ok(await http.get("/permissions"))) == 2, "its permission rows stay"

    # a role added while it was retired has no row for it yet: restoring adds exactly that one
    await _ok(await http.post("/roles", json={"name": "auditor"}), 201)
    back = await _ok(await http.post(f"/attributes/{made['id']}/restore"))
    assert (back["removed_at"], back["permission_rows"], back["description"]) == (None, 1, "kg")
    assert next(p for p in await _ok(await http.get("/permissions")) if p["id"] == row["id"])["can_write"] is True

    # registering a retired key by hand is a restore too, and may give it a new description
    await _ok(await http.delete(f"/attributes/{made['id']}"), 204)
    again = await _ok(await http.post("/attributes", json={"entity_type": "things", "attr_key": "weight", "description": "grams"}), 201)
    assert (again["id"], again["restored"], again["description"], again["removed_at"], again["permission_rows"]) == (made["id"], True, "grams", None, 0)
    await _ok(await http.delete(f"/attributes/{made['id']}"), 204)
    kept = await _ok(await http.post("/attributes", json={"entity_type": "things", "attr_key": "weight"}), 201)
    assert kept["description"] == "grams", "no description given: the old one stays"

    assert (await http.delete(f"/attributes/{NONE}")).status_code == 404
    assert (await http.post(f"/attributes/{NONE}/restore")).status_code == 404


async def test_sync_registers_what_is_in_the_data_and_skips_what_was_retired(stack):
    http, _, _, _ = stack
    assert await _ok(await http.post("/sync-attrs")) == {"discovered": 2, "registered": 2, "inserted": 4, "retired_in_data": 0}
    found = await _ok(await http.get("/attributes"))
    assert [(a["attr_key"], a["origin"]) for a in found] == [("colour", "discovered"), ("size", "discovered")]
    assert await _ok(await http.post("/sync-attrs")) == {"discovered": 2, "registered": 0, "inserted": 0, "retired_in_data": 0}

    await _ok(await http.delete(f"/attributes/{found[0]['id']}"), 204)
    await _ok(await http.post("/roles", json={"name": "auditor"}), 201)
    # the retired key is counted and left alone; the new role gets a row for the key still in use
    assert await _ok(await http.post("/sync-attrs")) == {"discovered": 2, "registered": 0, "inserted": 0, "retired_in_data": 1}
    assert [a["attr_key"] for a in await _ok(await http.get("/attributes"))] == ["size"]


# ── the two grids ───────────────────────────────────────────────────────

async def test_an_attribute_permission_changes_only_in_what_is_named(stack):
    http, _, _, _ = stack
    await _ok(await http.post("/sync-attrs"))
    rows = await _ok(await http.get("/permissions", params={"entity_type": "things"}))
    assert [(p["attr_key"], p["role_name"]) for p in rows] == [("colour", "reader"), ("colour", "writer"), ("size", "reader"), ("size", "writer")]
    assert await _ok(await http.get("/permissions", params={"entity_type": "nothing"})) == []
    one = rows[0]
    assert (await _ok(await http.patch(f"/permissions/{one['id']}", json={"can_read": False}))) == {**one, "can_read": False}
    assert (await _ok(await http.patch(f"/permissions/{one['id']}", json={"can_write": True}))) == {**one, "can_read": False, "can_write": True}
    assert (await _ok(await http.patch(f"/permissions/{one['id']}", json={}))) == {**one, "can_read": False, "can_write": True}
    assert (await http.patch(f"/permissions/{NONE}", json={"can_read": True})).status_code == 404


async def test_a_resource_permission_changes_only_in_what_is_named(stack):
    http, _, _, _ = stack
    await _ok(await http.post("/roles", json={"name": "auditor"}), 201)
    rows = await _ok(await http.get("/resource-permissions", params={"resource_type": "things"}))
    assert len(rows) == 1 and rows[0]["role_name"] == "auditor"
    assert await _ok(await http.get("/resource-permissions", params={"resource_type": "nothing"})) == []
    one = rows[0]
    assert (await _ok(await http.patch(f"/resource-permissions/{one['id']}", json={"can_delete": True, "can_list": False}))) == {**one, "can_delete": True, "can_list": False}
    assert (await _ok(await http.patch(f"/resource-permissions/{one['id']}", json={}))) == {**one, "can_delete": True, "can_list": False}
    assert (await http.patch(f"/resource-permissions/{NONE}", json={"can_list": True})).status_code == 404


# ── organisation roles ──────────────────────────────────────────────────

async def test_a_role_is_granted_and_revoked_with_the_service_asked_and_told(stack):
    http, _, hooks, org = stack
    granted = await _ok(await http.post("/organisation-roles", json={"organisation_id": org, "role_name": "writer"}), 201)
    assert {k: v for k, v in granted.items() if k != "id"} == {"organisation_id": org, "role_name": "writer"}
    assert hooks.seen == [("validate grant", "writer"), ("granted", "writer", "ann")]
    assert await _ok(await http.get("/organisation-roles")) == [
        {"id": granted["id"], "organisation_id": org, "organisation_name": "Acme", "organisation_gln": "8712345000004", "role_name": "writer"}]

    twice = await http.post("/organisation-roles", json={"organisation_id": org, "role_name": "writer"})
    assert (twice.status_code, twice.json()["detail"]) == (409, "This organisation already has that role, or it does not exist")
    nowhere = await http.post("/organisation-roles", json={"organisation_id": NONE, "role_name": "writer"})
    assert nowhere.status_code == 409, "an organisation that does not exist"

    hooks.seen.clear()
    await _ok(await http.delete(f"/organisation-roles/{granted['id']}"), 204)
    assert hooks.seen == [("validate removal", "writer"), ("revoked", "writer", "ann")]
    assert await _ok(await http.get("/organisation-roles")) == []
    assert (await http.delete(f"/organisation-roles/{NONE}")).status_code == 404


async def test_a_grant_or_a_removal_the_service_refuses_leaves_nothing_behind(stack):
    http, _, hooks, org = stack
    unknown = await http.post("/organisation-roles", json={"organisation_id": org, "role_name": "nobody"})
    assert (unknown.status_code, unknown.json()["detail"], hooks.seen) == (422, "Unknown or inactive role", [])
    await _ok(await http.patch("/roles/reader", json={"active": False}))
    assert (await http.post("/organisation-roles", json={"organisation_id": org, "role_name": "reader"})).status_code == 422

    hooks.seen.clear()
    hooks.refuse_grant = True
    assert (await http.post("/organisation-roles", json={"organisation_id": org, "role_name": "writer"})).status_code == 422
    assert hooks.seen == [("validate grant", "writer")] and await _ok(await http.get("/organisation-roles")) == []

    hooks.refuse_grant = False
    granted = await _ok(await http.post("/organisation-roles", json={"organisation_id": org, "role_name": "writer"}), 201)
    hooks.seen.clear()
    hooks.refuse_removal = True
    assert (await http.delete(f"/organisation-roles/{granted['id']}")).status_code == 409
    assert hooks.seen == [("validate removal", "writer")], "refused before anything is recorded"
    assert len(await _ok(await http.get("/organisation-roles"))) == 1


# ── the gate ────────────────────────────────────────────────────────────

async def test_each_method_asks_the_gate_for_its_own_action_and_a_refusal_changes_nothing(stack):
    http, gate, _, org = stack
    gate.allowed = set()
    refused = [
        ("read", await http.get("/attributes")), ("read", await http.get("/permissions")), ("read", await http.get("/resource-permissions")),
        ("create", await http.post("/attributes", json={"entity_type": "things", "attr_key": "x"})),
        ("create", await http.post("/sync-attrs")), ("create", await http.post("/roles", json={"name": "auditor"})),
        ("create", await http.post("/organisation-roles", json={"organisation_id": org, "role_name": "writer"})),
        ("update", await http.patch("/roles/writer", json={"active": False})), ("update", await http.patch(f"/permissions/{NONE}", json={})),
        ("update", await http.patch(f"/resource-permissions/{NONE}", json={})), ("update", await http.post(f"/attributes/{NONE}/restore")),
        ("delete", await http.delete(f"/attributes/{NONE}")), ("delete", await http.delete(f"/organisation-roles/{NONE}")),
    ]
    assert [r.status_code for _, r in refused] == [403] * len(refused)
    assert gate.asked == [(action, "rbac") for action, _ in refused]
    gate.allowed = {"read"}
    assert await _ok(await http.get("/attributes", params={"include_removed": "true"})) == []
    assert len(await _ok(await http.get("/roles"))) == 2 and await _ok(await http.get("/organisation-roles")) == []
