"""
simulator.py - Simulation des capteurs agricoles
Génère des mesures aléatoires réalistes toutes les 60 secondes.
"""

import random
import time
from datetime import datetime
from app.models import get_db, creer_mesure
from app.config import COLLECTION_CAPTEURS, COLLECTION_MESURES, SIMULATION_INTERVAL


# Plages de valeurs par type de capteur
PLAGES = {
    "temperature": {"min": 15.0, "max": 40.0, "unite": "°C"},
    "humidite":    {"min": 20.0, "max": 100.0, "unite": "%"},
    "ph_sol":      {"min": 5.0,  "max": 9.0,   "unite": "pH"},
}


def generer_valeur(type_capteur):
    """Génère une valeur aléatoire réaliste selon le type de capteur."""
    plage = PLAGES[type_capteur]
    return round(random.uniform(plage["min"], plage["max"]), 2)


def simuler_mesures():
    """
    Boucle principale de simulation.
    Récupère tous les capteurs et insère une mesure par capteur
    toutes les SIMULATION_INTERVAL secondes.
    """
    db = get_db()
    capteurs_col = db[COLLECTION_CAPTEURS]
    mesures_col = db[COLLECTION_MESURES]

    print("[SIMULATOR] Démarrage de la simulation des capteurs...")

    while True:
        capteurs = list(capteurs_col.find({}))

        if not capteurs:
            print("[SIMULATOR] Aucun capteur trouvé, attente...")
            time.sleep(5)
            continue

        timestamp = datetime.utcnow()
        mesures_a_inserer = []

        for capteur in capteurs:
            type_capteur = capteur["type"]

            # Vérification du type (sécurité)
            if type_capteur not in PLAGES:
                print(f"[SIMULATOR] Type inconnu : {type_capteur}, ignoré.")
                continue

            valeur = generer_valeur(type_capteur)
            unite = PLAGES[type_capteur]["unite"]

            mesure = creer_mesure(
                capteur_id=capteur["capteur_id"],
                valeur=valeur,
                unite=unite,
                timestamp=timestamp
            )
            mesures_a_inserer.append(mesure)

        if mesures_a_inserer:
            mesures_col.insert_many(mesures_a_inserer)
            print(f"[SIMULATOR] {len(mesures_a_inserer)} mesures insérées à {timestamp.strftime('%H:%M:%S')}")

        # Attendre avant la prochaine simulation
        time.sleep(SIMULATION_INTERVAL)
