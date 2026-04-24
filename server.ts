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
    gimbal: {
      pitch: 0,
      yaw: 0
    },
    remoteControl: {
      connected: true,
      signalStrength: 95,
      sticks: {
        lx: 0, ly: 0,
        rx: 0, ry: 0
      }
    },
    connection: {
      type: "WIFI",
      quality: 100,
      protocol: "MAVLink 2.0",
      status: "CONNECTED",
      latency: 24,
      throughput: 1.2
    },
    geofence: {
      enabled: false,
      center: { lat: 1.3521, lng: 103.8198 },
      radius: 500, // meters
      violated: false
    },
    isProgramming: false,
    programmingProgress: 0,
    missionProgress: 0,
    missionStatus: "WAITING_FOR_ORDERS",
    waypoints: [],
    gps: {
      satellites: 18,
      hdop: 0.8,
      status: "3D_FIX"
    },
    missionHistory: [],
    calibration: {
      imu: "CALIBRATED",
      compass: "CALIBRATED",
      gimbal: "READY",
      gps: "CALIBRATED",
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

    // Dynamic Connection Telemetry
    if (droneState.connection.status === "CONNECTED") {
      const baseLatency = droneState.connection.type === "USB" ? 5 : 20;
      droneState.connection.latency = baseLatency + Math.floor(Math.random() * 10);
      droneState.connection.throughput = (droneState.connection.type === "USB" ? 12.5 : 2.4) + (Math.random() - 0.5) * 0.5;
    }

    // Geofence Violation Check
    if (droneState.geofence.enabled) {
      const R = 6371e3; // Earth radius in meters
      const φ1 = droneState.lat * Math.PI/180;
      const φ2 = droneState.geofence.center.lat * Math.PI/180;
      const Δφ = (droneState.geofence.center.lat - droneState.lat) * Math.PI/180;
      const Δλ = (droneState.geofence.center.lng - droneState.lng) * Math.PI/180;

      const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
                Math.cos(φ1) * Math.cos(φ2) *
                Math.sin(Δλ/2) * Math.sin(Δλ/2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
      const distance = R * c;

      droneState.geofence.violated = distance > droneState.geofence.radius;
    } else {
      droneState.geofence.violated = false;
    }

    if (droneState.status === "FLYING") {
      // Adjustment based on weather (high wind speed slows down or caps altitude)
      const windFactor = Math.max(0.5, 1 - (droneState.weather.windSpeed / 20));
      
      droneState.lat += (Math.random() - 0.5) * 0.0001;
      droneState.lng += (Math.random() - 0.5) * 0.0001;
      droneState.alt = Math.min(120, droneState.alt + (Math.random() - 0.2) * 5 * windFactor);
      droneState.battery -= 0.1;
      droneState.speed = 15 * windFactor;
      droneState.heading = (droneState.heading + (Math.random() - 0.5) * 10) % 360;

      // Record History
      droneState.missionHistory.push({
        lat: droneState.lat,
        lng: droneState.lng,
        alt: droneState.alt,
        speed: droneState.speed,
        timestamp: Date.now()
      });
      if (droneState.missionHistory.length > 500) droneState.missionHistory.shift();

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
      const obstacleTypes = ["TREE", "BUILDING", "OTHER_DRONE", "PERSON", "VEHICLE"];
      
      // Generate 2-3 random detections
      for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) {
        const type = obstacleTypes[Math.floor(Math.random() * obstacleTypes.length)];
        const distance = 5 + Math.random() * 45; // 5m to 50m
        detections.push({
          id: `det_${i}_${Date.now()}`,
          label: type,
          confidence: 0.85 + Math.random() * 0.14,
          distance: distance,
          // Box: [x, y, width, height] as percentage of viewport
          box: [
            10 + Math.random() * 60, 
            10 + Math.random() * 60, 
            15 + Math.random() * 20, 
            15 + Math.random() * 30
          ]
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
      } else if (cmd.type === "ADD_WAYPOINT") {
        droneState.waypoints.push(cmd.payload);
        io.emit("telemetry", droneState);
      } else if (cmd.type === "CLEAR_WAYPOINTS") {
        droneState.waypoints = [];
        io.emit("telemetry", droneState);
      } else if (cmd.type === "CONNECT_USB") {
        droneState.connection.type = "USB";
        droneState.connection.status = "CONNECTING";
        setTimeout(() => {
          droneState.connection.status = "CONNECTED";
          droneState.connection.quality = 100;
          io.emit("telemetry", droneState);
        }, 1500);
      } else if (cmd.type === "CONNECT_WIFI") {
        droneState.connection.type = "WIFI";
        droneState.connection.status = "CONNECTING";
        setTimeout(() => {
          droneState.connection.status = "CONNECTED";
          droneState.connection.quality = 85;
          io.emit("telemetry", droneState);
        }, 2000);
      } else if (cmd.type === "PROGRAM_CONTROLLER") {
        if (droneState.status !== "IDLE") return;
        droneState.isProgramming = true;
        droneState.programmingProgress = 0;
        let progress = 0;
        const interval = setInterval(() => {
          progress += 4;
          droneState.programmingProgress = progress;
          if (progress >= 100) {
            droneState.isProgramming = false;
            droneState.programmingProgress = 0;
            clearInterval(interval);
          }
          io.emit("telemetry", droneState);
        }, 300);
      } else if (cmd.type === "SET_GEOFENCE") {
        droneState.geofence = { ...droneState.geofence, ...cmd.payload, violated: false };
        io.emit("telemetry", droneState);
      } else if (cmd.type === "TOGGLE_GEOFENCE") {
        droneState.geofence.enabled = !droneState.geofence.enabled;
        io.emit("telemetry", droneState);
      } else if (cmd.type === "GIMBAL_MOVE") {
        droneState.gimbal.pitch = Math.max(-90, Math.min(0, droneState.gimbal.pitch + cmd.payload.pitch));
        droneState.gimbal.yaw = (droneState.gimbal.yaw + cmd.payload.yaw) % 360;
        io.emit("telemetry", droneState);
      } else if (cmd.type === "RC_STICK_MOVE") {
        droneState.remoteControl.sticks = { ...droneState.remoteControl.sticks, ...cmd.payload };
        // Simple physics simulation for RC sticks
        if (droneState.status === "FLYING") {
           droneState.lat += droneState.remoteControl.sticks.ry * 0.0001;
           droneState.lng += droneState.remoteControl.sticks.rx * 0.0001;
           droneState.alt += droneState.remoteControl.sticks.ly * 5;
           droneState.heading = (droneState.heading + droneState.remoteControl.sticks.lx * 10) % 360;
        }
        io.emit("telemetry", droneState);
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
