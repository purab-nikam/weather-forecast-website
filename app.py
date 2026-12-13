
from flask import Flask, render_template, request, jsonify
import requests

app = Flask(__name__)

GEO_URL = "https://geocoding-api.open-meteo.com/v1/search"
WEATHER_URL = "https://api.open-meteo.com/v1/forecast"


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/api/weather")
def get_weather():

    city = request.args.get("city", "").strip()

    if not city:
        return jsonify({"error": "Please enter a city name"}), 400

    try:
        geo = requests.get(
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
            return jsonify({"error": "City not found. Try another city."}), 404

        place = results[0]

        weather = requests.get(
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

        return jsonify({
            "location": {
                "city": place["name"],
                "country": place.get("country", ""),
                "latitude": place["latitude"],
                "longitude": place["longitude"]
            },
            "weather": weather.json()
        })

    except requests.RequestException as error:
        app.logger.error("Weather API error: %s", error)
        return jsonify({
            "error": "Weather service unavailable. Please try again."
        }), 502


if __name__ == "__main__":
    app.run(debug=True)
