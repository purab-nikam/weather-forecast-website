from flask import Flask, render_template, request, jsonify
import requests
import time
import threading

from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

app = Flask(__name__)

GEO_URL = "https://geocoding-api.open-meteo.com/v1/search"
WEATHER_URL = "https://api.open-meteo.com/v1/forecast"

# -------------------------------
# CACHE SETTINGS
# -------------------------------

CACHE_DURATION = 600  # 10 minutes

weather_cache = {}
cache_lock = threading.Lock()


# -------------------------------
# REQUEST SESSION WITH RETRIES
# -------------------------------

session = requests.Session()


retry_strategy = Retry(
    total=2,
    connect=2,
    read=1,
    status=2,
    backoff_factor=1,
    backoff_max=4,
    status_forcelist=[500, 502, 503, 504],
    allowed_methods=["GET"],
    respect_retry_after_header=False
)

adapter = HTTPAdapter(max_retries=retry_strategy)

session.mount("https://", adapter)
session.mount("http://", adapter)


# -------------------------------
# HOME PAGE
# -------------------------------

@app.route("/")
def home():
    return render_template("index.html")


# -------------------------------
# WEATHER API
# -------------------------------

@app.route("/api/weather")
def get_weather():

    city = request.args.get("city", "").strip()

    if not city:
        return jsonify({
            "error": "Please enter a city name"
        }), 400

    # Normalize city name for caching
    cache_key = city.casefold()

    # ---------------------------
    # CHECK CACHE
    # ---------------------------

    with cache_lock:

        cached_data = weather_cache.get(cache_key)

        if cached_data:

            if time.time() - cached_data["timestamp"] < CACHE_DURATION:

                app.logger.info("Weather cache HIT: %s", city)

                return jsonify(cached_data["data"])

            else:
                del weather_cache[cache_key]

    # ---------------------------
    # FETCH WEATHER DATA
    # ---------------------------

    try:

        app.logger.info("Fetching fresh weather: %s", city)

        # GEOCODING REQUEST

        geo = session.get(
            GEO_URL,
            params={
                "name": city,
                "count": 1,
                "language": "en",
                "format": "json"
            },
            timeout=15
        )

        geo.raise_for_status()

        results = geo.json().get("results", [])

        if not results:
            return jsonify({
                "error": "City not found. Try another city."
            }), 404

        place = results[0]

        # WEATHER REQUEST

        weather = session.get(
            WEATHER_URL,
            params={
                "latitude": place["latitude"],
                "longitude": place["longitude"],

                "current": [
                    "temperature_2m",
                    "relative_humidity_2m",
                    "apparent_temperature",
                    "is_day",
                    "precipitation",
                    "weather_code",
                    "wind_speed_10m",
                    "surface_pressure"
                ],

                "hourly": [
                    "temperature_2m",
                    "precipitation_probability",
                    "weather_code"
                ],

                "daily": [
                    "weather_code",
                    "temperature_2m_max",
                    "temperature_2m_min",
                    "precipitation_probability_max",
                    "sunrise",
                    "sunset",
                    "uv_index_max"
                ],

                "forecast_days": 7,
                "timezone": "auto"
            },
            timeout=20
        )

        weather.raise_for_status()

        # -----------------------
        # RESPONSE DATA
        # -----------------------

        response_data = {
            "location": {
                "city": place["name"],
                "country": place.get("country", ""),
                "latitude": place["latitude"],
                "longitude": place["longitude"]
            },

            "weather": weather.json()
        }

        # -----------------------
        # SAVE IN CACHE
        # -----------------------

        with cache_lock:

            weather_cache[cache_key] = {
                "timestamp": time.time(),
                "data": response_data
            }

        app.logger.info("Weather data cached: %s", city)

        return jsonify(response_data)

    # ---------------------------
    # ERROR HANDLING
    # ---------------------------

    except requests.HTTPError as error:

        status_code = (
            error.response.status_code
            if error.response is not None
            else 502
        )

        app.logger.error(
            "Weather HTTP error (%s): %s",
            status_code,
            error
        )

        if status_code == 429:
            return jsonify({
                "error": "Weather service is busy. Please try again shortly."
            }), 503

        return jsonify({
            "error": "Weather service temporarily unavailable."
        }), 502

    except requests.RequestException as error:

        app.logger.error("Weather connection error: %s", error)

        return jsonify({
            "error": "Unable to connect to weather service."
        }), 502

    except (ValueError, KeyError, TypeError) as error:

        app.logger.exception("Weather data processing error: %s", error)

        return jsonify({
            "error": "Unable to process weather information."
        }), 502


# -------------------------------
# RUN APPLICATION
# -------------------------------

if __name__ == "__main__":
    app.run(debug=False)
