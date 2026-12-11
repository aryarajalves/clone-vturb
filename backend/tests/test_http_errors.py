from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.main import app, init_db, init_super_admin
from app.models.user import User

init_db()
init_super_admin()
client = TestClient(app)


def _get_super_admin_headers():
    res = client.post(
        "/auth/login",
        json={"email": settings.SUPER_ADMIN_EMAIL, "password": settings.SUPER_ADMIN_PASSWORD},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _get_admin_headers():
    email = "admin_no_http_errors@teste.com"
    db = SessionLocal()
    try:
        if not db.query(User).filter(User.email == email).first():
            db.add(
                User(
                    email=email,
                    name="Admin No Http Errors",
                    password_hash=hash_password("SenhaForte2026!@#"),
                    role="admin",
                    is_super_admin=False,
                )
            )
            db.commit()
    finally:
        db.close()
    res = client.post("/auth/login", json={"email": email, "password": "SenhaForte2026!@#"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_http_errors_endpoints_restricted_to_super_admin():
    assert client.get("/server/http-errors/").status_code == 401
    admin_headers = _get_admin_headers()
    assert client.get("/server/http-errors/", headers=admin_headers).status_code == 403
    assert client.delete("/server/http-errors/", headers=admin_headers).status_code == 403


def test_middleware_captures_http_error_and_lists_with_brt_timestamp():
    headers = _get_super_admin_headers()

    # Provoca um 404 intencional com query contendo token para testar mascaramento
    r404 = client.get("/videos/nao-existe-erro-http-teste-999?token=segredo123")
    assert r404.status_code == 404

    list_res = client.get(
        "/server/http-errors/?page=1&limit=10&status_group=404&search=nao-existe-erro-http-teste-999",
        headers=headers,
    )
    assert list_res.status_code == 200
    body = list_res.json()
    assert body["total"] >= 1
    found = body["items"][0]
    assert found["status_code"] == 404
    assert found["method"] == "GET"
    assert found["created_at_brt"] is not None
    assert "segredo123" not in (found["query_string"] or "")
    assert "token=****" in (found["query_string"] or "")

    # Exclui o registro criado
    del_res = client.delete(f"/server/http-errors/{found['id']}", headers=headers)
    assert del_res.status_code == 200


def test_http_errors_bulk_delete_select_all_across_pages():
    headers = _get_super_admin_headers()

    # Gera 2 erros 404 com prefixo único
    client.get("/videos/__bulk_err_keep_1")
    client.get("/videos/__bulk_err_del_2")

    res = client.get("/server/http-errors/?page=1&limit=10&search=__bulk_err_", headers=headers)
    assert res.status_code == 200
    items = res.json()["items"]
    keep_item = next(i for i in items if "__bulk_err_keep_1" in i["path"])
    del_item = next(i for i in items if "__bulk_err_del_2" in i["path"])

    # Seleção global com filtro search excluindo keep_item
    bulk_res = client.post(
        "/server/http-errors/bulk-delete",
        headers=headers,
        json={
            "select_all": True,
            "excluded_ids": [keep_item["id"]],
            "status_group": "404",
            "search": "__bulk_err_",
        },
    )
    assert bulk_res.status_code == 200
    assert bulk_res.json()["deleted_count"] >= 1

    # Confirma que keep_item sobreviveu e del_item foi excluído
    after = client.get("/server/http-errors/?page=1&limit=10&search=__bulk_err_", headers=headers).json()["items"]
    after_ids = {i["id"] for i in after}
    assert keep_item["id"] in after_ids
    assert del_item["id"] not in after_ids

    # Limpeza final
    client.delete(f"/server/http-errors/{keep_item['id']}", headers=headers)
