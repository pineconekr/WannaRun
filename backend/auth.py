# 담당: 서솔빈
# 회원가입·로그인·로그아웃

import hashlib
import secrets
import time
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import AuthSession, User
from backend.schemas import LoginRequest, SignupRequest, TokenResponse, UserResponse

router = APIRouter(prefix="/api/auth", tags=["인증"])
password_hasher = PasswordHash.recommended()
bearer = HTTPBearer(auto_error=False)
SESSION_SECONDS = 24 * 60 * 60
Db = Annotated[Session, Depends(get_db)]
Credentials = Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def find_session(db: Db, credentials: Credentials) -> AuthSession | None:
    """올바르고 만료되지 않은 토큰의 세션. 없으면 None."""
    if credentials is None:
        return None
    session = db.get(AuthSession, token_digest(credentials.credentials))
    return session if session is not None and session.expires_at > time.time() else None


def require_session(db: Db, credentials: Credentials) -> AuthSession:
    session = find_session(db, credentials)
    if session is not None:
        return session
    raise HTTPException(
        status_code=401,
        detail="로그인이 필요해요. 다시 로그인해 주세요.",
        headers={"WWW-Authenticate": "Bearer"},
    )


CurrentSession = Annotated[AuthSession, Depends(require_session)]
# 로그인하지 않아도 되는 API용. 토큰이 없거나 맞지 않으면 None입니다.
OptionalSession = Annotated[AuthSession | None, Depends(find_session)]


@router.post("/signup", response_model=UserResponse, status_code=201)
def signup(data: SignupRequest, db: Db):
    user = User(
        username=data.username,
        password_hash=password_hasher.hash(data.password.get_secret_value()),
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="이미 쓰고 있는 아이디예요. 다른 아이디를 입력해 주세요.") from None
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Db):
    user = db.scalar(select(User).where(User.username == data.username))
    if user is None or not password_hasher.verify(
        data.password.get_secret_value(), user.password_hash
    ):
        raise HTTPException(status_code=401, detail="아이디 또는 비밀번호가 맞지 않아요.")
    token = secrets.token_urlsafe(32)
    db.add(AuthSession(
        token_hash=token_digest(token),
        user_id=user.id,
        expires_at=time.time() + SESSION_SECONDS,
    ))
    db.commit()
    return TokenResponse(access_token=token, expires_in=SESSION_SECONDS)


@router.post("/logout", status_code=204)
def logout(db: Db, session: CurrentSession):
    db.delete(session)
    db.commit()
    return Response(status_code=204)
