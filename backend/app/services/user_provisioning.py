"""Onboarding defaults for newly registered users."""

from sqlalchemy.orm import Session

from app.constants.domains import CANONICAL_DOMAIN_SLUGS
from app.models.domain import Domain


def provision_default_domains(db: Session, user_id: int) -> list[Domain]:
    existing = {
        row.name
        for row in db.query(Domain).filter(Domain.user_id == user_id).all()
    }
    created: list[Domain] = []
    for name in sorted(CANONICAL_DOMAIN_SLUGS):
        if name in existing:
            continue
        domain = Domain(
            name=name,
            user_id=user_id,
            exclude_from_neglect=(name == "life"),
        )
        db.add(domain)
        created.append(domain)
    if created:
        db.flush()
    return created