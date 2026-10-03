# Database migrations

This project uses Flask-Migrate. From the `backend` directory:

```powershell
python -m flask --app run db upgrade
python -m flask --app run db check
```

The initial revision c91d1d7de014 is already committed. Do not run db init again.
For future model changes, generate a new revision with db migrate, review it,
then test upgrade/downgrade on a disposable database. Back up existing data
before applying migrations. A legacy create_all database requires schema
comparison before adopting the revision; never blindly stamp it.
