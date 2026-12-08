"""Flask CLI commands: `flask seed`, `flask escalate`, `flask retry-emails`, `flask create-admin`."""

from __future__ import annotations

import click


def register_cli(app) -> None:
    @app.cli.command("seed")
    @click.option("--yes", is_flag=True, help="Do not ask before wiping existing data.")
    def seed_cmd(yes: bool):
        """Wipe all data and load the demo seed."""
        from .services.demo_seed import reset_demo_data

        if not yes:
            click.confirm("This deletes ALL existing data. Continue?", abort=True)
        result = reset_demo_data()
        click.echo(f"Seeded: {result['counts']}")
        click.echo(f"Password for every demo account: {result['password']}")
        for email in result["accounts"]:
            click.echo(f"  - {email}")

    @app.cli.command("wipe")
    @click.option("--yes", is_flag=True, help="Do not ask for confirmation.")
    def wipe_cmd(yes: bool):
        """Delete ALL data (users, sites, logs, complaints) and stored photos/QRs."""
        from .services.demo_seed import wipe_all

        if not yes:
            click.confirm("This deletes ALL data and uploaded photos. Continue?", abort=True)
        wipe_all()
        click.echo("All data deleted. Create the first admin with: flask create-admin")

    @app.cli.command("seed-if-empty")
    def seed_if_empty_cmd():
        """Load the demo seed only when SEED_DEMO_IF_EMPTY=1 and there are no users (container start)."""
        import os

        from .models import User
        from .services.demo_seed import seed_demo_data

        if os.getenv("SEED_DEMO_IF_EMPTY", "0").lower() not in ("1", "true", "yes"):
            return
        if User.query.first() is not None:
            click.echo("Database already has users; demo seed skipped.")
            return
        result = seed_demo_data()
        click.echo(f"Demo data seeded: {result['counts']} (password {result['password']})")

    @app.cli.command("escalate")
    def escalate_cmd():
        """Run the escalation job once."""
        from .services.escalation import escalate_overdue

        click.echo(escalate_overdue())

    @app.cli.command("retry-emails")
    def retry_cmd():
        """Run the email retry job once."""
        from .services.notifications import retry_pending_emails

        click.echo(retry_pending_emails())

    @app.cli.command("create-admin")
    @click.option("--name", prompt=True)
    @click.option("--email", prompt=True)
    @click.option("--password", prompt=True, hide_input=True, confirmation_prompt=True)
    def create_admin(name: str, email: str, password: str):
        """Create the first Admin account on a fresh production database."""
        from .auth.routes import hash_password
        from .extensions import db
        from .models import User
        from .utils.time import utcnow

        email = email.strip().lower()
        if User.query.filter_by(email_id=email).first():
            raise click.ClickException("That email already exists.")
        db.session.add(
            User(
                name=name,
                email_id=email,
                password_hash=hash_password(password),
                role="Admin",
                is_active=True,
                created_at=utcnow(),
            )
        )
        db.session.commit()
        click.echo(f"Admin {email} created.")
