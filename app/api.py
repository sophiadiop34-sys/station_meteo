"""
api.py - API REST Flask pour la Station Météo Agricole
Expose les routes de consultation des données capteurs.
"""

from flask import Flask, jsonify
from flask_cors import CORS
from datetime import datetime

from app.queries import (
    get_toutes_mesures,
    get_anomalies,
    get_temperature_moyenne,
    get_evolution_capteur
)
from app.models import get_db
from app.config import COLLECTION_CAPTEURS, API_HOST, API_PORT


app = Flask(__name__)

# Activation de CORS pour autoriser les appels depuis le frontend Web
CORS(app)


def serialiser(doc):
    """Convertit les champs non-sérialisables (ObjectId, datetime) en str."""
    if isinstance(doc, list):
        return [serialiser(d) for d in doc]
    if isinstance(doc, dict):
        return {k: serialiser(v) for k, v in doc.items()}
    if isinstance(doc, datetime):
        return doc.strftime("%Y-%m-%dT%H:%M:%SZ")
    return doc


# ─────────────────────────────────────────────
# Route : toutes les mesures
# ─────────────────────────────────────────────
@app.route("/mesures", methods=["GET"])
def mesures():
    """Retourne les 100 dernières mesures triées par timestamp décroissant."""
    try:
        data = get_toutes_mesures()
        return jsonify(serialiser(data)), 200
    except Exception as e:
        return jsonify({"erreur": str(e)}), 500


# ─────────────────────────────────────────────
# Route : anomalies (humidité < 30%)
# ─────────────────────────────────────────────
@app.route("/anomalies", methods=["GET"])
def anomalies():
    """Retourne les mesures d'humidité inférieures à 30%."""
    try:
        data = get_anomalies()
        return jsonify(serialiser(data)), 200
    except Exception as e:
        return jsonify({"erreur": str(e)}), 500


# ─────────────────────────────────────────────
# Route : température moyenne par parcelle (24h)
# ─────────────────────────────────────────────
@app.route("/temperature_moyenne", methods=["GET"])
def temperature_moyenne():
    """Retourne la moyenne de température par parcelle sur les 24 dernières heures."""
    try:
        data = get_temperature_moyenne()
        return jsonify(serialiser(data)), 200
    except Exception as e:
        return jsonify({"erreur": str(e)}), 500


# ─────────────────────────────────────────────
# Route : évolution horaire d'un capteur
# ─────────────────────────────────────────────
@app.route("/evolution/<capteur_id>", methods=["GET"])
def evolution(capteur_id):
    """Retourne l'évolution horaire des mesures d'un capteur donné."""
    try:
        data = get_evolution_capteur(capteur_id)
        if not data:
            return jsonify({"message": f"Aucune donnée pour le capteur {capteur_id}"}), 404
        return jsonify(serialiser(data)), 200
    except Exception as e:
        return jsonify({"erreur": str(e)}), 500


# ─────────────────────────────────────────────
# Route : liste des capteurs
# ─────────────────────────────────────────────
@app.route("/capteurs", methods=["GET"])
def capteurs():
    """Retourne la liste de tous les capteurs enregistrés."""
    try:
        db = get_db()
        data = list(db[COLLECTION_CAPTEURS].find({}, {"_id": 0}))
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"erreur": str(e)}), 500


# ─────────────────────────────────────────────
# Route : santé de l'API
# ─────────────────────────────────────────────
@app.route("/health", methods=["GET"])
def health():
    """Vérifie que l'API est opérationnelle."""
    return jsonify({"status": "ok", "message": "Station Météo API opérationnelle"}), 200


def run_api():
    """Lance le serveur Flask."""
    app.run(host=API_HOST, port=API_PORT, debug=False)
