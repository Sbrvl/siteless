import pytest

from siteless import cli


def test_unknown_command_exits_with_usage(capsys: pytest.CaptureFixture[str]) -> None:
    with pytest.raises(SystemExit):
        cli.main(["serve"])
    assert "api,worker,migrate" in capsys.readouterr().err.replace(" ", "")


def test_dispatches_to_the_command(monkeypatch: pytest.MonkeyPatch) -> None:
    called: list[str] = []
    monkeypatch.setitem(cli.COMMANDS, "migrate", (lambda _: called.append("migrate"), ""))
    cli.main(["migrate"])
    assert called == ["migrate"]


def test_mcp_runs_stdio_by_default_and_http_on_request(monkeypatch: pytest.MonkeyPatch) -> None:
    called: list[object] = []
    monkeypatch.setattr(cli, "run_stdio", lambda _: called.append("stdio"))
    monkeypatch.setattr(cli, "run_http", lambda _, port: called.append(("http", port)))
    cli.main(["mcp"])
    cli.main(["mcp", "--http", "--port", "9100"])
    assert called == ["stdio", ("http", 9100)]


def test_gazetteer_load_passes_force(monkeypatch: pytest.MonkeyPatch) -> None:
    called: list[bool] = []
    monkeypatch.setattr(cli, "run_gazetteer_load", lambda _, force: called.append(force))
    cli.main(["gazetteer", "load"])
    cli.main(["gazetteer", "load", "--force"])
    assert called == [False, True]
