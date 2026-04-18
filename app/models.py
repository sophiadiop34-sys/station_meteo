"""
models.py - Définition des modèles de données et initialisation MongoDB
"""

from pymongo import MongoClient, DESCENDING
from datetime import datetime
from app.config import MONGO_URI, DATABASE_NAME, COLLECTION_CAPTEURS, COLLECTION_MESURES


def get_db():
    """Retourne la base de données MongoDB."""
    client = MongoClient(MONGO_URI)
    return client[DATABASE_NAME]


def init_capteurs(db):
    """
    Initialise la collection capteurs avec des données de base.
    Ne réinsère pas si les capteurs existent déjà.
    """
    collection = db[COLLECTION_CAPTEURS]

    # Liste des capteurs à initialiser
    capteurs = [
        {"capteur_id": "C1", "parcelle": "Parcelle A", "type": "temperature"},
        {"capteur_id": "C2", "parcelle": "Parcelle A", "type": "humidite"},
        {"capteur_id": "C3", "parcelle": "Parcelle A", "type": "ph_sol"},
        {"capteur_id": "C4", "parcelle": "Parcelle B", "type": "temperature"},
        {"capteur_id": "C5", "parcelle": "Parcelle B", "type": "humidite"},
        {"capteur_id": "C6", "parcelle": "Parcelle B", "type": "ph_sol"},
        {"capteur_id": "C7", "parcelle": "Parcelle C", "type": "temperature"},
        {"capteur_id": "C8", "parcelle": "Parcelle C", "type": "humidite"},
        {"capteur_id": "C9", "parcelle": "Parcelle C", "type": "ph_sol"},
    ]

    for capteur in capteurs:
        # Insertion uniquement si le capteur n'existe pas encore
        if not collection.find_one({"capteur_id": capteur["capteur_id"]}):
            collection.insert_one(capteur)
            print(f"[INIT] Capteur {capteur['capteur_id']} inséré.")

    print("[INIT] Initialisation des capteurs terminée.")
    return capteurs


def creer_mesure(capteur_id, valeur, unite, timestamp=None):
    """
    Crée un document mesure conforme au schéma MongoDB.
    """
    return {
        "capteur_id": capteur_id,
        "valeur": round(valeur, 2),
        "timestamp": timestamp if timestamp else datetime.utcnow(),
        "unite": unite,
    }


def creer_index(db):
    """
    Crée les index MongoDB pour optimiser les requêtes.
    """
    mesures = db[COLLECTION_MESURES]
    mesures.create_index([("capteur_id", DESCENDING)])
    mesures.create_index([("timestamp", DESCENDING)])
    mesures.create_index([("capteur_id", DESCENDING), ("timestamp", DESCENDING)])
    print("[INDEX] Index créés sur la collection mesures.")
