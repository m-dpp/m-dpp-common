"""Retiring a role on an installation that already holds its rows.

Real SQL against an in-memory SQLite database. `retire_roles` takes an async
session; `_Async` below wraps a plain one, because the statements are what is
under test and the suite carries no async SQLite driver.
"""

import uuid

import pytest
from sqlalchemy import Column, String, create_engine, select
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import DeclarativeBase, Session

from m_dpp_common.rbac import (
    FULL,
    JRC_ROLES,
    READ,
    RETIRED_ROLES,
    AttrPermissionMixin,
    OrganisationRoleMixin,
    RbacAttributeMixin,
    ResourcePermissionMixin,
    RoleMixin,
    retire_roles,
)


class Base(DeclarativeBase):
    pass


class Organisation(Base):
    __tablename__ = "organisations"
    id = Column(PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String)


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


class _Async:
    """The slice of AsyncSession `retire_roles` uses, over a sync Session."""

    def __init__(self, session: Session):
        self._s = session

    async def execute(self, stmt):
        return self._s.execute(stmt)

    async def delete(self, obj):
        self._s.delete(obj)

    async def flush(self):
        self._s.flush()

    async def commit(self):
        self._s.commit()


@pytest.fixture
def session():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    with Session(engine) as s:
        yield s


def _installation(s: Session) -> tuple[Organisation, Organisation]:
    """What an installation seeded BEFORE the retirement looks like."""
    platform, helpdesk = Organisation(name="Platform"), Organisation(name="Helpdesk")
    s.add_all([platform, helpdesk])
    s.add_all([Role(name=n, label=n, description="") for n in ("platform_admin", "administrator", "laboratory")])
    s.flush()
    s.add_all([
        OrganisationRole(organisation_id=platform.id, role_name="platform_admin"),
        OrganisationRole(organisation_id=platform.id, role_name="administrator"),
        OrganisationRole(organisation_id=helpdesk.id, role_name="administrator"),
        ResourcePermission(role_name="platform_admin", resource_type="fibre_nodes", **FULL),
        ResourcePermission(role_name="platform_admin", resource_type="declarations", **READ),
        # looser than platform_admin on this one, as an admin might have set it
        ResourcePermission(role_name="administrator", resource_type="declarations", **FULL),
        ResourcePermission(role_name="laboratory", resource_type="declarations", **READ),
    ])
    for key, pa_write, adm_write in (("tolerance", True, True), ("description", False, True), ("note", False, False)):
        s.add(RbacAttribute(entity_type="fibre_nodes", attr_key=key))
        s.add(AttrPermission(entity_type="fibre_nodes", attr_key=key, role_name="platform_admin", can_read=True, can_write=pa_write))
        s.add(AttrPermission(entity_type="fibre_nodes", attr_key=key, role_name="administrator", can_read=True, can_write=adm_write))
        s.add(AttrPermission(entity_type="fibre_nodes", attr_key=key, role_name="laboratory", can_read=True, can_write=False))
    s.commit()
    return platform, helpdesk


async def _retire(s: Session, **kw) -> dict:
    return await retire_roles(
        _Async(s),
        resource_permission_model=ResourcePermission,
        attr_permission_model=AttrPermission,
        **kw,
    )


def test_administrator_is_retired_not_seeded():
    assert "administrator" not in {name for name, *_ in JRC_ROLES}
    assert RETIRED_ROLES == {"administrator": "platform_admin"}


async def test_the_successor_inherits_what_the_retired_role_was_granted(session):
    """The platform organisation held both roles and permissions are a union,
    so what only `administrator` granted must not be lost with it."""
    _installation(session)
    await _retire(session)

    write = {
        p.attr_key: p.can_write
        for p in session.execute(
            select(AttrPermission).where(AttrPermission.role_name == "platform_admin")
        ).scalars()
    }
    assert write == {"tolerance": True, "description": True, "note": False}

    declarations = session.execute(
        select(ResourcePermission).where(
            ResourcePermission.role_name == "platform_admin",
            ResourcePermission.resource_type == "declarations",
        )
    ).scalar_one()
    assert declarations.can_create and declarations.can_delete


async def test_nothing_names_the_retired_role_afterwards(session):
    _installation(session)
    out = await _retire(session, role_model=Role, organisation_role_model=OrganisationRole)

    for model in (ResourcePermission, AttrPermission, OrganisationRole):
        assert session.execute(select(model).where(model.role_name == "administrator")).first() is None
    assert session.get(Role, "administrator") is None
    assert out["roles"] == 1 and out["assignments"] == 2 and out["permission_rows"] == 4


async def test_other_roles_are_untouched(session):
    _installation(session)
    await _retire(session, role_model=Role, organisation_role_model=OrganisationRole)

    lab = session.execute(select(AttrPermission).where(AttrPermission.role_name == "laboratory")).scalars().all()
    assert len(lab) == 3 and not any(p.can_write for p in lab)
    assert session.get(Role, "laboratory") is not None


async def test_an_organisation_is_not_handed_the_successor(session):
    """Folding is about permission ROWS. An organisation that held only the
    retired role does not become a platform administrator by upgrade."""
    platform, helpdesk = _installation(session)
    await _retire(session, role_model=Role, organisation_role_model=OrganisationRole)

    held = {
        (a.organisation_id, a.role_name) for a in session.execute(select(OrganisationRole)).scalars()
    }
    assert held == {(platform.id, "platform_admin")}
    assert helpdesk.id not in {org for org, _ in held}


async def test_an_app_without_role_tables_only_cleans_its_matrices(session):
    """Both apps: no `roles`, no `organisation_roles` — those are identity's."""
    _installation(session)
    out = await _retire(session)
    assert out["roles"] == 0 and out["assignments"] == 0
    assert session.get(Role, "administrator") is not None  # not this service's to delete


async def test_it_is_idempotent(session):
    _installation(session)
    await _retire(session, role_model=Role, organisation_role_model=OrganisationRole)
    again = await _retire(session, role_model=Role, organisation_role_model=OrganisationRole)
    assert again == {"folded": 0, "permission_rows": 0, "assignments": 0, "roles": 0}
