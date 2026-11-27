import pytest
from app.core.rate_limit import limiter


@pytest.fixture(autouse=True)
def reset_rate_limiter_before_each_test():
    """Limpa contadores em memória do slowapi entre testes para evitar falso positivo por IP testclient."""
    try:
        limiter.reset()
    except Exception:
        pass
    yield
