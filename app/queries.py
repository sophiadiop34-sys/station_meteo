"""
queries.py - Requêtes MongoDB avec aggregate()
Toutes les analyses sont réalisées via le pipeline d'agrégation MongoDB.
"""

from datetime import datetime, timedelta
from app.models import get_db
from app.config import COLLECTION_CAPTEURS, COLLECTION_MESURES, MAX_MESURES


def get_toutes_mesures():
    """
    Retourne les MAX_MESURES dernières mesures, triées par timestamp décroissant.
    Joint la collection capteurs pour obtenir la parcelle.
    """
    db = get_db()
    pipeline = [
        {"$sort": {"timestamp": -1}},
        {"$limit": MAX_MESURES},
        {
            "$lookup": {
                "from": COLLECTION_CAPTEURS,
                "localField": "capteur_id",
                "foreignField": "capteur_id",
                "as": "capteur_info"
            }
        },
        {"$unwind": {"path": "$capteur_info", "preserveNullAndEmptyArrays": True}},
        {
            "$project": {
                "_id": 0,
                "capteur_id": 1,
                "valeur": 1,
                "unite": 1,
                "timestamp": 1,
                "parcelle": "$capteur_info.parcelle",
                "type": "$capteur_info.type"
            }
        }
    ]
    return list(db[COLLECTION_MESURES].aggregate(pipeline))


def get_anomalies():
    """
    Détecte les anomalies :
    - Humidité < 30%
    Utilise aggregate() avec $match et $lookup.
    """
    db = get_db()

    # D'abord récupérer les capteurs de type humidite
    capteurs_humidite = [
        c["capteur_id"]
        for c in db[COLLECTION_CAPTEURS].find({"type": "humidite"}, {"capteur_id": 1})
    ]

    pipeline = [
        {
            "$match": {
                "capteur_id": {"$in": capteurs_humidite},
                "valeur": {"$lt": 30}
            }
        },
        {"$sort": {"timestamp": -1}},
        {"$limit": MAX_MESURES},
        {
            "$lookup": {
                "from": COLLECTION_CAPTEURS,
                "localField": "capteur_id",
                "foreignField": "capteur_id",
                "as": "capteur_info"
            }
        },
        {"$unwind": {"path": "$capteur_info", "preserveNullAndEmptyArrays": True}},
        {
            "$project": {
                "_id": 0,
                "capteur_id": 1,
                "valeur": 1,
                "unite": 1,
                "timestamp": 1,
                "parcelle": "$capteur_info.parcelle",
                "type": "$capteur_info.type"
            }
        }
    ]
    return list(db[COLLECTION_MESURES].aggregate(pipeline))


def get_temperature_moyenne():
    """
    Calcule la moyenne de température par parcelle pour les dernières 24h.
    Utilise aggregate() avec $match, $lookup, $group.
    """
    db = get_db()
    depuis = datetime.utcnow() - timedelta(hours=24)

    # Capteurs de type temperature
    capteurs_temp = [
        c["capteur_id"]
        for c in db[COLLECTION_CAPTEURS].find({"type": "temperature"}, {"capteur_id": 1})
    ]

    pipeline = [
        {
            "$match": {
                "capteur_id": {"$in": capteurs_temp},
                "timestamp": {"$gte": depuis}
            }
        },
        {
            "$lookup": {
                "from": COLLECTION_CAPTEURS,
                "localField": "capteur_id",
                "foreignField": "capteur_id",
                "as": "capteur_info"
            }
        },
        {"$unwind": "$capteur_info"},
        {
            "$group": {
                "_id": "$capteur_info.parcelle",
                "moyenne_temperature": {"$avg": "$valeur"},
                "nb_mesures": {"$sum": 1},
                "min_temp": {"$min": "$valeur"},
                "max_temp": {"$max": "$valeur"}
            }
        },
        {
            "$project": {
                "_id": 0,
                "parcelle": "$_id",
                "moyenne_temperature": {"$round": ["$moyenne_temperature", 2]},
                "nb_mesures": 1,
                "min_temp": {"$round": ["$min_temp", 2]},
                "max_temp": {"$round": ["$max_temp", 2]}
            }
        },
        {"$sort": {"parcelle": 1}}
    ]
    return list(db[COLLECTION_MESURES].aggregate(pipeline))


def get_evolution_capteur(capteur_id):
    """
    Retourne l'évolution horaire d'un capteur donné.
    Groupe les mesures par heure avec $hour.
    """
    db = get_db()

    pipeline = [
        {"$match": {"capteur_id": capteur_id}},
        {"$sort": {"timestamp": -1}},
        {"$limit": 200},  # Limiter pour les performances
        {
            "$group": {
                "_id": {
                    "annee": {"$year": "$timestamp"},
                    "mois": {"$month": "$timestamp"},
                    "jour": {"$dayOfMonth": "$timestamp"},
                    "heure": {"$hour": "$timestamp"}
                },
                "moyenne": {"$avg": "$valeur"},
                "min_valeur": {"$min": "$valeur"},
                "max_valeur": {"$max": "$valeur"},
                "nb_mesures": {"$sum": 1},
                "unite": {"$first": "$unite"}
            }
        },
        {
            "$project": {
                "_id": 0,
                "heure": {
                    "$dateFromParts": {
                        "year": "$_id.annee",
                        "month": "$_id.mois",
                        "day": "$_id.jour",
                        "hour": "$_id.heure"
                    }
                },
                "moyenne": {"$round": ["$moyenne", 2]},
                "min_valeur": {"$round": ["$min_valeur", 2]},
                "max_valeur": {"$round": ["$max_valeur", 2]},
                "nb_mesures": 1,
                "unite": 1
            }
        },
        {"$sort": {"heure": -1}}
    ]
    return list(db[COLLECTION_MESURES].aggregate(pipeline))
