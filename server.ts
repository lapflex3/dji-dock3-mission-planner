import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
    },
  });

  const PORT = 3000;

  // Health check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", message: "AeroOps API is running" });
  });

  // Simulated Telemetry Feed
  let droneState = {
    lat: 1.3521, // Singapore (asia-southeast1)
    lng: 103.8198,
    alt: 0,
    battery: 100,
    speed: 0,
    heading: 0,
    status: "IDLE",
    weather: {
      temp: 31,
      humidity: 82,
      windSpeed: 4.2,
      condition: "PARTLY_CLOUDY",
      forecast: [
        { time: "14:00", temp: 32, condition: "SUNNY" },
        { time: "16:00", temp: 30, condition: "RAIN" },
        { time: "18:00", temp: 28, condition: "CLOUDY" }
      ]
    },
    iotSensors: {
      temp: 32.4, // Ground station temp (ESP32)
      humidity: 78.2,
      airQualityIndex: 42,
      vibration: 0.01,
      lastSync: new Date().toISOString()
    }
  };

  setInterval(() => {
    // Dynamic Weather Changes
    droneState.weather.windSpeed = Math.max(2, droneState.weather.windSpeed + (Math.random() - 0.5));
    droneState.iotSensors.temp += (Math.random() - 0.5) * 0.1;

    if (droneState.status === "FLYING") {
      // Adjustment based on weather (high wind speed slows down or caps altitude)
      const windFactor = Math.max(0.5, 1 - (droneState.weather.windSpeed / 20));
      
      droneState.lat += (Math.random() - 0.5) * 0.0001;
      droneState.lng += (Math.random() - 0.5) * 0.0001;
      droneState.alt = Math.min(120, droneState.alt + (Math.random() - 0.2) * 5 * windFactor);
      droneState.battery -= 0.1;
      droneState.speed = 15 * windFactor;
      droneState.heading = (droneState.heading + (Math.random() - 0.5) * 10) % 360;
      if (droneState.battery <= 0) {
        droneState.status = "EMERGENCY_LANDING";
        droneState.battery = 0;
      }
    } else if (droneState.status === "CHARGING") {
      droneState.battery = Math.min(100, droneState.battery + 0.5);
      if (droneState.battery === 100) droneState.status = "IDLE";
    }

    io.emit("telemetry", droneState);
  }, 1000);

  io.on("connection", (socket) => {
    console.log("Client connected to telemetry feed");
    socket.emit("telemetry", droneState);

    socket.on("command", (cmd) => {
      console.log("Received command:", cmd);
      if (cmd.type === "TAKEOFF") {
        droneState.status = "FLYING";
        droneState.alt = 10;
      } else if (cmd.type === "LAND") {
        droneState.status = "LANDING";
        const landInterval = setInterval(() => {
            droneState.alt -= 2;
            if (droneState.alt <= 0) {
                droneState.alt = 0;
                droneState.status = "IDLE";
                clearInterval(landInterval);
            }
            io.emit("telemetry", droneState);
        }, 500);
      } else if (cmd.type === "DOCK") {
        droneState.status = "CHARGING";
      }
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
