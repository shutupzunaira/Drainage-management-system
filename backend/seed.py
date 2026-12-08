"""Load demo data: `python seed.py` (wipes existing data first).

Creates 1 Admin, 2 Staff, 5 Students (password Demo@123), ~12 sites with QR codes,
~60 logs over two months and complaints in every state.
"""

import sys

from app import create_app
from app.extensions import db
from app.services.demo_seed import reset_demo_data

if __name__ == "__main__":
    app = create_app()
    with app.app_context():
        if "--create-tables" in sys.argv:
            db.create_all()
        result = reset_demo_data()
        print(f"\nSeeded {result['counts']}")
        print(f"\nDemo password for every account: {result['password']}")
        for email in result["accounts"]:
            print(f"  {email}")
