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
    missionProgress: 0,
    missionStatus: "WAITING_FOR_ORDERS",
    gps: {
      satellites: 18,
      hdop: 0.8,
      status: "3D_FIX"
    },
    calibration: {
      imu: "CALIBRATED",
      compass: "CALIBRATED",
      gimbal: "READY",
      progress: 0
    },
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

      // Mission progression simulation
      droneState.missionProgress = (droneState.missionProgress + 0.5) % 100;
      if (droneState.missionProgress < 25) {
        droneState.missionStatus = "NAVIGATING_TO_WAYPOINT_1";
      } else if (droneState.missionProgress < 50) {
        droneState.missionStatus = "SURVEILLANCE_GRID_ALPHA";
      } else if (droneState.missionProgress < 75) {
        droneState.missionStatus = "NAVIGATING_TO_WAYPOINT_2";
      } else {
        droneState.missionStatus = "RETURNING_TO_HOME_BASE";
      }

      if (droneState.battery <= 0) {
        droneState.status = "EMERGENCY_LANDING";
        droneState.battery = 0;
      }
    } else if (droneState.status === "CHARGING") {
      droneState.battery = Math.min(100, droneState.battery + 0.5);
      if (droneState.battery === 100) droneState.status = "IDLE";
    }

    // Simulated Object Detection
    const detections = [];
    if (droneState.status === "FLYING") {
      if (Math.random() > 0.3) {
        detections.push({
          id: "v1",
          label: "VEHICLE",
          confidence: 0.95 + Math.random() * 0.04,
          box: [20 + Math.random() * 50, 20 + Math.random() * 50, 100, 60]
        });
      }
      if (Math.random() > 0.5) {
        detections.push({
          id: "p1",
          label: "PERSON",
          confidence: 0.88 + Math.random() * 0.1,
          box: [40 + Math.random() * 30, 40 + Math.random() * 30, 40, 80]
        });
      }
    }

    io.emit("telemetry", { ...droneState, detections });
  }, 1000);

  io.on("connection", (socket) => {
    console.log("Client connected to telemetry feed");
    socket.emit("telemetry", droneState);

    socket.on("command", (cmd) => {
      console.log("Received command:", cmd);
      if (cmd.type === "TAKEOFF") {
        droneState.status = "FLYING";
        droneState.alt = 10;
        droneState.missionProgress = 0;
        droneState.missionStatus = "TAKEOFF_SEQUENCE";
      } else if (cmd.type === "LAND") {
        droneState.status = "LANDING";
        droneState.missionStatus = "LANDING_INITIATED";
        const landInterval = setInterval(() => {
            droneState.alt -= 2;
            if (droneState.alt <= 0) {
                droneState.alt = 0;
                droneState.status = "IDLE";
                droneState.missionStatus = "WAITING_FOR_ORDERS";
                clearInterval(landInterval);
            }
            io.emit("telemetry", droneState);
        }, 500);
      } else if (cmd.type === "DOCK") {
        droneState.status = "CHARGING";
        droneState.missionStatus = "DOCK_CHARGING";
      } else if (cmd.type.startsWith("CALIBRATE_")) {
        const component = cmd.type.split("_")[1].toLowerCase();
        droneState.calibration[component] = "CALIBRATING";
        droneState.calibration.progress = 0;
        let progress = 0;
        const interval = setInterval(() => {
          progress += 5;
          droneState.calibration.progress = progress;
          if (progress >= 100) {
            droneState.calibration[component] = "CALIBRATED";
            droneState.calibration.progress = 0;
            clearInterval(interval);
          }
          io.emit("telemetry", droneState);
        }, 200);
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
