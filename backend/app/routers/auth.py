from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.auth import (
    clear_auth_cookie,
    create_access_token,
    get_current_user,
    hash_password,
    set_auth_cookie,
    verify_password,
)
from app.database import get_db
from app.models.user import User
from app.schemas.auth import LoginRequest, RegisterRequest, RegistrationInfoRead, UserRead
from app.services.registration import assert_registration_allowed, registration_mode
from app.services.user_provisioning import provision_default_domains

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/registration", response_model=RegistrationInfoRead)
def registration_info():
    return RegistrationInfoRead(mode=registration_mode())


@router.post("/register")
def register(body: RegisterRequest, db: Session = Depends(get_db)):
    assert_registration_allowed(body.invite_token)

    username = body.username.strip()
    if not username:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Username must not be empty",
        )

    if db.query(User).filter(User.username == username).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username already taken",
        )
    if db.query(User).filter(User.email == body.email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )

    user = User(
        username=username,
        email=body.email,
        password_hash=hash_password(body.password),
    )
    db.add(user)
    db.flush()
    provision_default_domains(db, user.id)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id)
    response = JSONResponse(
        content={"authenticated": True, "token_type": "cookie"},
    )
    set_auth_cookie(response, token)
    return response


@router.post("/login")
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == body.username).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )
    token = create_access_token(user.id)
    response = JSONResponse(
        content={"authenticated": True, "token_type": "cookie"},
    )
    set_auth_cookie(response, token)
    return response


@router.post("/logout")
def logout():
    response = JSONResponse(content={"ok": True})
    clear_auth_cookie(response)
    return response


@router.get("/me", response_model=UserRead)
def me(current_user: User = Depends(get_current_user)):
    return current_user