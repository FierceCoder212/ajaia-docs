from django.core.management.base import BaseCommand

from docs.seed import DEMO_PASSWORD, seed_demo_data


class Command(BaseCommand):
    help = "Create the demo users (alice/bob/carol@ajaia.demo) and a shared welcome document."

    def handle(self, *args, **options):
        created = seed_demo_data()
        self.stdout.write("Seeded demo data." if created else "Demo data already present.")
        self.stdout.write(f"Password for all demo users: {DEMO_PASSWORD}")
