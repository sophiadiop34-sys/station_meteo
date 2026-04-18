"""
main.py - Point d'entrée principal de l'application Station Météo
Lance simultanément l'API Flask et la simulation des capteurs.
"""

import threading
import time
from app.models import get_db, init_capteurs, creer_index
from app.simulator import simuler_mesures
from app.api import run_api


def attendre_mongodb(max_tentatives=10, delai=3):
    """
    Attend que MongoDB soit disponible avant de démarrer.
    Évite les erreurs de connexion au démarrage.
    """
    from pymongo import MongoClient
    from app.config import MONGO_URI

    for i in range(max_tentatives):
        try:
            client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=2000)
            client.admin.command("ping")
            print("[MAIN] Connexion MongoDB établie.")
            return True
        except Exception:
            print(f"[MAIN] MongoDB non disponible, tentative {i+1}/{max_tentatives}...")
            time.sleep(delai)

    print("[MAIN] Impossible de se connecter à MongoDB. Arrêt.")
    return False


def main():
    print("=" * 50)
    print("  🌱 Station Météo Agricole - Démarrage")
    print("=" * 50)

    # 1. Attendre MongoDB
    if not attendre_mongodb():
        return

    # 2. Initialiser la base de données
    db = get_db()
    init_capteurs(db)
    creer_index(db)

    # 3. Lancer la simulation dans un thread séparé (daemon)
    thread_simulator = threading.Thread(target=simuler_mesures, daemon=True)
    thread_simulator.start()
    print("[MAIN] Thread de simulation démarré.")

    # 4. Lancer l'API Flask (bloquant, dans le thread principal)
    print("[MAIN] Démarrage de l'API Flask sur http://0.0.0.0:5000")
    run_api()


if __name__ == "__main__":
    main()
