import os

# URI de connexion MongoDB (via Docker réseau interne)
MONGO_URI = os.getenv("MONGO_URI", "mongodb://mongodb:27017")

# Nom de la base de données
DATABASE_NAME = "station_meteo"

# Collections
COLLECTION_CAPTEURS = "capteurs"
COLLECTION_MESURES = "mesures"

# Port de l'API Flask
API_PORT = 5000
API_HOST = "0.0.0.0"

# Intervalle de simulation (secondes)
SIMULATION_INTERVAL = 60

# Limites de mesures retournées par l'API
MAX_MESURES = 100
