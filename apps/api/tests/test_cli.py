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
