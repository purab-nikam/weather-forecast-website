
let weatherData = null;
let currentCity = "Nashik";
let temperatureUnit = "celsius";
let refreshTimer = null;
let temperatureChart = null;
let rainChart = null;

const $ = id => document.getElementById(id);


// WEATHER CONDITIONS

function getWeatherInfo(code) {
    if (code === 0) return ["Clear Sky", "☀️"];
    if ([1, 2, 3].includes(code)) return ["Partly Cloudy", "⛅"];
    if ([45, 48].includes(code)) return ["Foggy", "🌫️"];
    if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code))
        return ["Rainy", "🌧️"];
    if ([71, 73, 75, 77, 85, 86].includes(code))
        return ["Snowy", "❄️"];
    if ([95, 96, 99].includes(code))
        return ["Thunderstorm", "⛈️"];

    return ["Cloudy", "☁️"];
}


// TEMPERATURE CONVERSION

function convertTemperature(value) {
    if (temperatureUnit === "fahrenheit") {
        return (value * 9 / 5) + 32;
    }
    return value;
}

function formatTemp(value) {
    return `${Math.round(convertTemperature(value))}°${temperatureUnit === "celsius" ? "C" : "F"}`;
}


// NAVIGATION

function navigateTo(page) {
    document.querySelectorAll(".page-section").forEach(section => {
        section.classList.toggle("active", section.id === page);
    });

    document.querySelectorAll(".nav-link").forEach(button => {
        button.classList.toggle("active", button.dataset.page === page);
    });

    const titles = {
        overview: ["Overview", "Your daily weather overview"],
        forecast: ["Forecast", "Explore upcoming weather"],
        analytics: ["Analytics", "Weather trends and insights"],
        settings: ["Settings", "Manage your preferences"]
    };

    $("pageTitle").textContent = titles[page][0];
    $("pageSubtitle").textContent = titles[page][1];

    if (page === "analytics" && weatherData) {
        renderCharts();
    }
}

document.querySelectorAll(".nav-link").forEach(button => {
    button.addEventListener("click", () => {
        navigateTo(button.dataset.page);
    });
});

document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => {
        navigateTo(button.dataset.go);
    });
});


// DARK MODE

function setTheme(isDark) {
    document.body.classList.toggle("dark", isDark);

    $("themeToggle").textContent = isDark ? "☀️" : "🌙";

    localStorage.setItem("weatherly-theme", isDark ? "dark" : "light");

    if (weatherData) {
        renderCharts();
    }
}

function toggleTheme() {
    setTheme(!document.body.classList.contains("dark"));
}

$("themeToggle").addEventListener("click", toggleTheme);
$("settingsTheme").addEventListener("click", toggleTheme);


// WEATHER FETCHING

async function searchWeather() {

    const city = $("cityInput").value.trim();

    if (!city) {
        showError("Please enter a city name.");
        return;
    }

    $("loadingMessage").classList.add("show");
    $("loadingMessage").textContent = `Fetching weather for ${city}...`;

    $("errorMessage").classList.remove("show");

    $("searchBtn").disabled = true;
    $("searchBtn").textContent = "Loading...";

    try {

        const response = await fetch(
            `/api/weather?city=${encodeURIComponent(city)}`
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Unable to fetch weather.");
        }

        weatherData = result;
        currentCity = result.location.city;

        renderWeather();

    } catch (error) {

        showError(error.message);

    } finally {

        $("loadingMessage").classList.remove("show");
        $("searchBtn").disabled = false;
        $("searchBtn").textContent = "Search";
    }
}

function showError(message) {
    $("errorMessage").textContent = message;
    $("errorMessage").classList.add("show");
}


// DISPLAY WEATHER

function renderWeather() {

    if (!weatherData) return;

    const location = weatherData.location;
    const data = weatherData.weather;
    const current = data.current;
    const daily = data.daily;

    const [condition, icon] = getWeatherInfo(current.weather_code);

    $("location").textContent =
        `${location.city}, ${location.country}`;

    $("currentDate").textContent =
        new Date(current.time).toLocaleString("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "long",
            hour: "numeric",
            minute: "2-digit"
        });

    $("temperature").textContent =
        formatTemp(current.temperature_2m);

    $("condition").textContent = condition;
    $("weatherIcon").textContent = icon;

    $("feels").textContent =
        `Feels like ${formatTemp(current.apparent_temperature)}`;

    $("humidity").textContent =
        `${current.relative_humidity_2m}%`;

    $("wind").textContent =
        `${current.wind_speed_10m} km/h`;

    $("pressure").textContent =
        `${Math.round(current.surface_pressure)} hPa`;

    $("uv").textContent =
        daily.uv_index_max[0];

    renderHourly();
    renderWeekly();
    renderCharts();
}


// HOURLY FORECAST

function getUpcomingHours() {

    const hourly = weatherData.weather.hourly;
    const current = weatherData.weather.current;

    const currentTime = new Date(current.time).getTime();

    return hourly.time
        .map((time, index) => ({ time, index }))
        .filter(item => new Date(item.time).getTime() >= currentTime)
        .slice(0, 24);
}

function createHourlyCards(items, targetId) {

    const hourly = weatherData.weather.hourly;

    $(targetId).innerHTML = items.map(item => {

        const i = item.index;
        const [condition, icon] =
            getWeatherInfo(hourly.weather_code[i]);

        const time = new Date(item.time).toLocaleTimeString(
            "en-IN",
            { hour: "numeric", minute: "2-digit" }
        );

        return `
            <div class="hour-card" title="${condition}">
                <p>${time}</p>
                <h2>${icon}</h2>
                <b>${formatTemp(hourly.temperature_2m[i])}</b>
                <p>${hourly.precipitation_probability[i]}% rain</p>
            </div>
        `;

    }).join("");
}

function renderHourly() {

    const upcoming = getUpcomingHours();

    createHourlyCards(upcoming.slice(0, 8), "overviewHourly");

    createHourlyCards(upcoming, "hourly");
}


// WEEKLY FORECAST

function renderWeekly() {

    const daily = weatherData.weather.daily;

    $("weekly").innerHTML = daily.time.map((day, i) => {

        const [condition, icon] =
            getWeatherInfo(daily.weather_code[i]);

        const dayName = new Date(day + "T12:00:00")
            .toLocaleDateString("en-IN", { weekday: "long" });

        return `
            <div class="day-row">
                <span><b>${dayName}</b></span>

                <span>${icon} ${condition}</span>

                <strong>
                    ${formatTemp(daily.temperature_2m_max[i])}
                    /
                    ${formatTemp(daily.temperature_2m_min[i])}
                </strong>
            </div>
        `;

    }).join("");
}


// ANALYTICS CHARTS

function renderCharts() {

    if (!weatherData || typeof Chart === "undefined") return;

    const hourly = weatherData.weather.hourly;
    const upcoming = getUpcomingHours().slice(0, 12);

    const labels = upcoming.map(item =>
        new Date(item.time).toLocaleTimeString("en-IN", {
            hour: "numeric"
        })
    );

    const temperatures = upcoming.map(item =>
        convertTemperature(hourly.temperature_2m[item.index])
    );

    const rain = upcoming.map(item =>
        hourly.precipitation_probability[item.index]
    );

    const dark = document.body.classList.contains("dark");
    const textColor = dark ? "#c4d0e0" : "#64748b";
    const gridColor = dark ? "#35455a" : "#e8eef5";

    if (temperatureChart) temperatureChart.destroy();
    if (rainChart) rainChart.destroy();

    const commonOptions = {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
            legend: {
                labels: { color: textColor }
            }
        },
        scales: {
            x: {
                ticks: { color: textColor },
                grid: { color: gridColor }
            },
            y: {
                ticks: { color: textColor },
                grid: { color: gridColor }
            }
        }
    };

    temperatureChart = new Chart($("temperatureChart"), {
        type: "line",
        data: {
            labels,
            datasets: [{
                label: `Temperature (°${temperatureUnit === "celsius" ? "C" : "F"})`,
                data: temperatures,
                borderColor: "#1686c9",
                backgroundColor: "rgba(22,134,201,0.12)",
                fill: true,
                tension: 0.4
            }]
        },
        options: commonOptions
    });

    rainChart = new Chart($("rainChart"), {
        type: "bar",
        data: {
            labels,
            datasets: [{
                label: "Rain Probability (%)",
                data: rain,
                backgroundColor: "#48b8e8",
                borderRadius: 6
            }]
        },
        options: {
            ...commonOptions,
            scales: {
                ...commonOptions.scales,
                y: {
                    ...commonOptions.scales.y,
                    min: 0,
                    max: 100
                }
            }
        }
    });
}


// TEMPERATURE SETTINGS

$("temperatureUnit").addEventListener("change", event => {

    temperatureUnit = event.target.value;

    renderWeather();
});


// REFRESH SETTINGS

function setRefreshInterval() {

    clearInterval(refreshTimer);

    const minutes = Number($("refreshInterval").value);

    refreshTimer = setInterval(
        searchWeather,
        minutes * 60 * 1000
    );
}

$("refreshInterval").addEventListener(
    "change",
    setRefreshInterval
);

$("refreshNow").addEventListener("click", searchWeather);


// SEARCH EVENTS

$("searchBtn").addEventListener("click", searchWeather);

$("cityInput").addEventListener("keydown", event => {
    if (event.key === "Enter") searchWeather();
});


// INITIALIZE APPLICATION

const savedTheme = localStorage.getItem("weatherly-theme");

setTheme(savedTheme === "dark");

temperatureUnit = $("temperatureUnit").value;

setRefreshInterval();

searchWeather();
