/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  LayoutDashboard, 
  Map as MapIcon, 
  Activity, 
  Video, 
  Settings, 
  LogOut, 
  Battery, 
  Navigation, 
  Wind, 
  ShieldAlert,
  Play,
  Pause,
  Square,
  Anchor,
  User as UserIcon,
  ChevronRight,
  Wifi,
  Signal,
  Radio,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ShieldCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { io, Socket } from 'socket.io-client';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';
import { MapContainer, TileLayer, Marker, Polyline, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { auth, loginWithGoogle, logout } from './lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
interface Weather {
  temp: number;
  humidity: number;
  windSpeed: number;
  condition: string;
  forecast: Array<{ time: string, temp: number, condition: string }>;
}

interface IoTSensors {
  temp: number;
  humidity: number;
  airQualityIndex: number;
  vibration: number;
  lastSync: string;
}

interface Detection {
  id: string;
  label: string;
  confidence: number;
  distance: number;
  box: [number, number, number, number]; // [x, y, w, h] in %
}

interface Telemetry {
  lat: number;
  lng: number;
  alt: number;
  battery: number;
  speed: number;
  heading: number;
  status: string;
  gimbal: {
    pitch: number;
    yaw: number;
  };
  remoteControl: {
    connected: boolean;
    signalStrength: number;
    sticks: {
      lx: number; ly: number;
      rx: number; ry: number;
    }
  };
  connection: {
    type: string;
    quality: number;
    protocol: string;
    status: string;
    latency: number;
    throughput: number;
  };
  geofence: {
    enabled: boolean;
    center: { lat: number, lng: number };
    radius: number;
    violated: boolean;
  };
  isProgramming: boolean;
  programmingProgress: number;
  missionProgress: number;
  missionStatus: string;
  waypoints: Array<{ lat: number, lng: number, alt: number }>;
  missionHistory: Array<{ lat: number, lng: number, alt: number, speed: number, timestamp: number }>;
  weather: Weather;
  iotSensors: IoTSensors;
  detections?: Detection[];
  gps: {
    satellites: number;
    hdop: number;
    status: string;
  };
  calibration: {
    imu: string;
    compass: string;
    gimbal: string;
    gps: string;
    progress: number;
  };
}

// --- Components ---

const SidebarItem = ({ icon: Icon, label, active, onClick }: { icon: any, label: string, active?: boolean, onClick: () => void }) => (
  <button 
    onClick={onClick}
    className={cn(
      "w-full h-16 flex items-center justify-center transition-all duration-200 group relative",
      active ? "text-cyan-400 bg-cyan-400/5 shadow-[inset_2px_0_0_0_#22d3ee]" : "text-slate-500 hover:text-cyan-400 hover:bg-white/5"
    )}
    title={label}
  >
    <Icon size={24} className={cn("transition-transform group-hover:scale-110", active && "drop-shadow-[0_0_8px_rgba(6,182,212,0.8)]")} />
  </button>
);

const StatsCard = ({ title, value, unit, icon: Icon, color }: { title: string, value: string | number, unit?: string, icon: any, color: string }) => (
  <div className="bg-black/40 border border-white/5 p-4 rounded-lg shadow-sm hover:shadow-cyan-900/10 transition-all border-l-2 border-l-cyan-500/30">
    <div className="flex justify-between items-start mb-2">
      <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{title}</h3>
      <Icon size={14} className="text-slate-600" />
    </div>
    <div className="flex items-baseline gap-1">
      <div className="text-2xl font-mono font-bold text-slate-100 group-hover:text-cyan-400 transition-colors">{value}</div>
      {unit && <div className="text-[10px] text-slate-500 font-mono font-medium">{unit}</div>}
    </div>
  </div>
);

// --- Pages ---

const Overview = ({ telemetry }: { telemetry: Telemetry }) => {
  const [history, setHistory] = useState<any[]>([]);

  useEffect(() => {
    setHistory(prev => [...prev.slice(-19), { 
      time: new Date().toLocaleTimeString(), 
      alt: telemetry.alt, 
      battery: telemetry.battery,
      wind: telemetry.weather.windSpeed 
    }]);
  }, [telemetry]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard title="Altitude" value={telemetry.alt.toFixed(1)} unit="m" icon={Navigation} color="bg-cyan-500" />
        <StatsCard title="Battery" value={telemetry.battery.toFixed(0)} unit="%" icon={Battery} color="bg-emerald-500" />
        <StatsCard title="Velocity" value={telemetry.speed.toFixed(1)} unit="m/s" icon={Activity} color="bg-orange-500" />
        <StatsCard title="Wind Speed" value={telemetry.weather.windSpeed.toFixed(1)} unit="m/s" icon={Wind} color="bg-blue-500" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-black/20 border border-white/5 p-4 rounded-lg h-64 lg:col-span-2">
           <div className="flex items-center justify-between mb-4">
            <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest px-2 border-l-2 border-cyan-500">Vertical Trajectory</h3>
            <div className="text-[10px] font-mono text-cyan-400/60 uppercase">Real-time Telemetry</div>
          </div>
          <ResponsiveContainer width="100%" height="80%">
            <AreaChart data={history}>
              <defs>
                <linearGradient id="colorAlt" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.2}/>
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
              <XAxis dataKey="time" hide />
              <YAxis stroke="#475569" fontSize={10} fontStyle="italic" />
              <Tooltip 
                contentStyle={{ backgroundColor: '#05070a', border: '1px solid #ffffff10', borderRadius: '4px' }}
                itemStyle={{ color: '#22d3ee', fontSize: '12px' }}
              />
              <Area type="monotone" dataKey="alt" stroke="#06b6d4" strokeWidth={2} fillOpacity={1} fill="url(#colorAlt)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* AI Monitoring / IoT Side Panel */}
        <div className="bg-black/20 border border-white/5 p-4 rounded-lg flex flex-col">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest px-2 border-l-2 border-amber-500">AI Monitor (ESP32-S3)</h3>
                <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                    <span className="text-[8px] font-mono text-emerald-500 uppercase">Synced</span>
                </div>
            </div>
            <div className="space-y-3 flex-1 overflow-y-auto">
                <div className="flex justify-between items-center bg-white/5 p-2 rounded">
                    <span className="text-[10px] text-slate-500">Station Temp</span>
                    <span className="text-xs font-mono text-slate-200">{telemetry.iotSensors.temp.toFixed(1)}°C</span>
                </div>
                <div className="flex justify-between items-center bg-white/5 p-2 rounded">
                    <span className="text-[10px] text-slate-500">AQ Index (PM2.5)</span>
                    <span className="text-xs font-mono text-emerald-400">{telemetry.iotSensors.airQualityIndex}</span>
                </div>
                <div className="flex justify-between items-center bg-white/5 p-2 rounded">
                    <span className="text-[10px] text-slate-500">Vibration Level</span>
                    <span className="text-xs font-mono text-orange-400">{telemetry.iotSensors.vibration.toFixed(3)}g</span>
                </div>
                
                <div className="mt-4 p-2 border border-blue-500/10 bg-blue-500/5 rounded">
                    <div className="text-[9px] font-bold text-blue-400 uppercase mb-1 flex items-center gap-1">
                        <Activity size={10} /> AI Recommendation
                    </div>
                    <p className="text-[10px] text-slate-400 leading-tight italic">
                        {telemetry.weather.windSpeed > 8 
                            ? "Dynamic speed capping active due to crosswinds. Altitude ceiling lowered to 80m."
                            : "Atmospheric conditions nominal. ESP32-S3 reporting stable ground vibration for landing."}
                    </p>
                </div>
            </div>
        </div>
      </div>
    </div>
  );
};

const MissionPlanner = ({ telemetry, onCommand }: { telemetry: Telemetry, onCommand: (type: string, payload?: any) => void }) => {
  const [playbackState, setPlaybackState] = useState({
    isPlaying: false,
    currentIndex: 0,
    speed: 1
  });

  const history = telemetry.missionHistory;

  useEffect(() => {
    let interval: any;
    if (playbackState.isPlaying && history.length > 0) {
      interval = setInterval(() => {
        setPlaybackState(prev => {
          const nextIndex = (prev.currentIndex + 1) % history.length;
          if (nextIndex === 0 && prev.currentIndex === history.length - 1) {
             return { ...prev, isPlaying: false, currentIndex: 0 };
          }
          return { ...prev, currentIndex: nextIndex };
        });
      }, 1000 / playbackState.speed);
    }
    return () => clearInterval(interval);
  }, [playbackState.isPlaying, playbackState.speed, history.length]);

  const togglePlayback = () => {
    setPlaybackState(prev => ({ 
        ...prev, 
        isPlaying: !prev.isPlaying,
        currentIndex: prev.currentIndex >= (history.length - 1) ? 0 : prev.currentIndex
    }));
  };

  const setSpeed = (speed: number) => {
    setPlaybackState(prev => ({ ...prev, speed }));
  };

  const currentPoint = history[playbackState.currentIndex];
  const pathCoordinates = history.map(p => [p.lat, p.lng] as [number, number]);

  // Geofence interaction
  const [isDefiningGeofence, setIsDefiningGeofence] = useState(false);
  const handleMapClick = (e: any) => {
    if (isDefiningGeofence) {
        onCommand('SET_GEOFENCE', { center: e.latlng, enabled: true });
        setIsDefiningGeofence(false);
        return;
    }
    
    if (playbackState.isPlaying) return;
    const { lat, lng } = e.latlng;
    onCommand('ADD_WAYPOINT', { lat, lng, alt: telemetry.alt });
  };

  return (
    <div className="flex flex-col gap-4 h-full">
      <div className="flex justify-between items-center bg-black/40 p-4 rounded-lg border border-white/5">
        <div className="flex items-center space-x-6">
          <div>
            <h1 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
              {playbackState.isPlaying ? "MISSION REPLAY" : "Flight Status"}
            </h1>
            <div className="flex items-center space-x-2">
              <div className={cn("w-1.5 h-1.5 rounded-full animate-pulse", playbackState.isPlaying ? "bg-orange-500" : "bg-emerald-400")}></div>
              <span className={cn("font-mono text-xs uppercase tracking-tighter italic font-bold", playbackState.isPlaying ? "text-orange-400" : "text-emerald-400")}>
                {playbackState.isPlaying ? `PLAYBACK [${playbackState.speed}X]` : telemetry.status}
              </span>
            </div>
          </div>
          <div className="h-8 w-px bg-white/10"></div>
          <div>
            <h1 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Global Positioning</h1>
            <div className="flex items-center gap-2">
                <span className={cn("text-[10px] font-bold uppercase py-0.5 px-1.5 rounded-sm", telemetry.gps.satellites > 12 ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-400")}>
                    {telemetry.gps.status}
                </span>
                <span className="text-slate-400 font-mono text-[10px]">{telemetry.lat.toFixed(4)}, {telemetry.lng.toFixed(4)}</span>
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          {!playbackState.isPlaying && (
            <>
              {telemetry.status === 'IDLE' || telemetry.status === 'CHARGING' ? (
                <button 
                  onClick={() => onCommand('TAKEOFF')}
                  className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full text-xs font-bold uppercase tracking-widest transition-all"
                >
                  Resume Mission
                </button>
              ) : (
                <button 
                  onClick={() => onCommand('LAND')}
                  className="px-6 py-2 bg-red-600 hover:bg-red-700 text-white rounded-full text-xs font-bold uppercase tracking-widest transition-all shadow-[0_0_15px_rgba(220,38,38,0.3)]"
                >
                  Emergency Land
                </button>
              )}
            </>
          )}
          <button 
            onClick={togglePlayback}
            className={cn(
              "px-6 py-2 rounded-full text-xs font-bold uppercase tracking-widest transition-all border flex items-center gap-2",
              playbackState.isPlaying ? "bg-orange-500/20 border-orange-500 text-orange-400" : "bg-slate-800 hover:bg-slate-700 border-white/10 text-white"
            )}
          >
            {playbackState.isPlaying ? <Pause size={12} /> : <Play size={12} />}
            {playbackState.isPlaying ? "Stop Replay" : "Replay History"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4 h-full relative z-0">
        <div className="col-span-3 rounded-lg overflow-hidden border border-cyan-900/30 relative z-0 shadow-2xl">
            {/* HUD Overlay */}
            <div className="absolute top-4 left-4 z-[1000] bg-black/60 backdrop-blur-md p-3 rounded border border-white/10 w-64">
                <div className="flex justify-between items-center mb-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                        {playbackState.isPlaying ? "Playback Progress" : "Mission Progress"}
                    </span>
                    <span className="text-[10px] font-mono text-cyan-400">
                        {playbackState.isPlaying ? ((playbackState.currentIndex / (history.length || 1)) * 100).toFixed(0) : telemetry.missionProgress.toFixed(0)}%
                    </span>
                </div>
                <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden mb-3">
                    <motion.div 
                        animate={{ width: `${playbackState.isPlaying ? (playbackState.currentIndex / (history.length || 1)) * 100 : telemetry.missionProgress}%` }}
                        className="bg-cyan-500 h-full shadow-[0_0_8px_cyan]"
                    />
                </div>
                <div className="flex items-center gap-2">
                    <Activity size={12} className="text-cyan-400" />
                    <span className="text-[11px] font-bold text-slate-200 uppercase tracking-tighter truncate">
                        {playbackState.isPlaying ? `Historical Frame ${playbackState.currentIndex}` : telemetry.missionStatus.replace(/_/g, ' ')}
                    </span>
                </div>
            </div>

            {playbackState.isPlaying && (
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-[1000] flex items-center gap-4 bg-black/80 backdrop-blur-xl border border-white/10 px-6 py-3 rounded-full shadow-2xl">
                    <button 
                        onClick={togglePlayback}
                        className="w-10 h-10 rounded-full bg-orange-600 flex items-center justify-center text-white hover:bg-orange-500 transition-all font-bold"
                    >
                        {playbackState.isPlaying ? <Pause size={18} /> : <Play size={18} />}
                    </button>
                    
                    <div className="h-4 w-px bg-white/20 mx-2"></div>
                    
                    <div className="flex gap-2">
                        {[1, 2, 4, 8].map(s => (
                            <button 
                                key={s}
                                onClick={() => setSpeed(s)}
                                className={cn(
                                    "px-3 py-1 rounded text-[10px] font-mono font-bold transition-all",
                                    playbackState.speed === s ? "bg-orange-500/20 text-orange-400 border border-orange-500/30" : "text-slate-500 hover:text-slate-300"
                                )}
                            >
                                {s}x
                            </button>
                        ))}
                    </div>

                    <div className="h-4 w-px bg-white/20 mx-2"></div>

                    <div className="flex flex-col">
                        <span className="text-[8px] text-slate-500 uppercase font-bold tracking-widest leading-none mb-1">Frame Index</span>
                        <span className="text-[10px] text-slate-200 font-mono leading-none">
                            {playbackState.currentIndex + 1} / {history.length || 0}
                        </span>
                    </div>
                </div>
            )}

            {!playbackState.isPlaying && telemetry.waypoints.length > 0 && (
                <div className="absolute top-4 right-4 z-[1000] flex gap-2">
                    <button 
                        onClick={() => onCommand('CLEAR_WAYPOINTS')}
                        className="bg-black/60 backdrop-blur-md text-[9px] font-bold uppercase text-red-400 border border-red-500/30 px-3 py-1.5 rounded hover:bg-red-500 hover:text-white transition-all shadow-lg"
                    >
                        Reset Path
                    </button>
                    <button 
                        className="bg-cyan-600 backdrop-blur-md text-[9px] font-bold uppercase text-white px-3 py-1.5 rounded hover:bg-cyan-500 transition-all shadow-lg"
                    >
                        Execute Autopilot
                    </button>
                </div>
            )}

            <MapContainer 
              center={[telemetry.lat, telemetry.lng]} 
              zoom={15} 
              style={{ height: '100%', width: '100%' }}
              onClick={handleMapClick}
            >
            <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            />
            {playbackState.isPlaying && history.length > 0 ? (
                <>
                    <Polyline positions={pathCoordinates} color="#f59e0b" weight={1} dashArray="5, 10" opacity={0.3} />
                    {currentPoint && <Marker position={[currentPoint.lat, currentPoint.lng]} />}
                    <Polyline positions={pathCoordinates.slice(0, playbackState.currentIndex + 1)} color="#f59e0b" weight={3} />
                </>
            ) : (
                <>
                    <Marker position={[telemetry.lat, telemetry.lng]} />
                    {telemetry.geofence.enabled && (
                        <Circle 
                            center={[telemetry.geofence.center.lat, telemetry.geofence.center.lng]} 
                            radius={telemetry.geofence.radius}
                            pathOptions={{ 
                                color: telemetry.geofence.violated ? '#ef4444' : '#10b981',
                                fillColor: telemetry.geofence.violated ? '#ef4444' : '#10b981',
                                fillOpacity: 0.1
                            }}
                        />
                    )}
                    {telemetry.waypoints.map((wp, idx) => (
                        <React.Fragment key={idx}>
                             <Marker position={[wp.lat, wp.lng]} icon={L.divIcon({
                                className: 'bg-cyan-500 border-2 border-white rounded-full flex items-center justify-center text-[8px] font-bold text-white',
                                html: (idx + 1).toString(),
                                iconSize: [16, 16]
                             })} />
                             {idx > 0 && (
                                 <Polyline positions={[[telemetry.waypoints[idx-1].lat, telemetry.waypoints[idx-1].lng], [wp.lat, wp.lng]]} color="#06b6d4" weight={2} />
                             )}
                        </React.Fragment>
                    ))}
                </>
            )}
            </MapContainer>
        </div>

        <div className="bg-black/20 border border-white/5 rounded-lg p-4 font-mono text-[10px] flex flex-col">
            <h3 className="text-slate-500 font-bold uppercase tracking-widest mb-4 pb-2 border-b border-white/5">Digital Containment</h3>
            
            <div className="space-y-4 mb-6">
                <div className="flex items-center justify-between">
                    <div className="flex flex-col">
                        <span className="text-[10px] text-slate-200 font-bold uppercase">Geofence Shield</span>
                        <span className="text-[8px] text-slate-500">RADIUS: {telemetry.geofence.radius}M</span>
                    </div>
                    <button 
                        onClick={() => onCommand('TOGGLE_GEOFENCE')}
                        className={cn(
                            "px-3 py-1 rounded text-[8px] font-bold uppercase transition-all",
                            telemetry.geofence.enabled ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" : "bg-slate-800 text-slate-400 border border-white/5"
                        )}
                    >
                        {telemetry.geofence.enabled ? "ENABLED" : "DISABLED"}
                    </button>
                </div>

                <button 
                    onClick={() => setIsDefiningGeofence(true)}
                    disabled={isDefiningGeofence}
                    className={cn(
                        "w-full py-2 rounded border text-[9px] font-bold uppercase tracking-wider transition-all",
                        isDefiningGeofence 
                            ? "bg-cyan-500/20 border-cyan-500 text-cyan-400 animate-pulse" 
                            : "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
                    )}
                >
                    {isDefiningGeofence ? "Click Map to Set Center" : "Redefine Perimeter"}
                </button>

                {telemetry.geofence.violated && (
                    <motion.div 
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg flex items-center gap-3"
                    >
                        <ShieldAlert className="text-red-500 animate-bounce" size={16} />
                        <div>
                            <p className="text-[10px] font-bold text-red-500 uppercase">Perimeter Breach!</p>
                            <p className="text-[8px] text-red-400">Drone outside containment zone.</p>
                        </div>
                    </motion.div>
                )}
            </div>

            <h3 className="text-slate-500 font-bold uppercase tracking-widest mb-4 pb-2 border-b border-white/5">Event Log</h3>
            <div className="flex-1 overflow-y-auto space-y-2">
                <div className="text-emerald-500/80">[SYSTEM] Connection secure.</div>
                {telemetry.missionProgress > 0 && <div className="text-cyan-400/80">[FLIGHT] {telemetry.missionStatus}</div>}
                {playbackState.isPlaying && (
                    <div className="text-orange-400/80 border-l border-orange-500/30 pl-2">
                        [REPLAY] Point {playbackState.currentIndex}: Alt {currentPoint?.alt.toFixed(1)}m
                    </div>
                )}
                <div className="text-slate-600">[{new Date().toLocaleTimeString()}] Heartbeat active.</div>
            </div>
            <div className="mt-4 pt-4 border-t border-white/5 space-y-2">
                <div className="flex justify-between">
                    <span className="text-slate-500">History Log</span>
                    <span className="text-slate-300">{history.length} Points</span>
                </div>
                <div className="flex justify-between">
                    <span className="text-slate-500">Active Task</span>
                    <span className="text-slate-300 truncate w-24 text-right">{telemetry.missionStatus}</span>
                </div>
            </div>
        </div>
      </div>
    </div>
  );
};

const CameraViewer = ({ telemetry }: { telemetry: Telemetry }) => (
    <div className="space-y-4">
        <div className="relative aspect-video bg-[#010203] rounded-lg overflow-hidden border border-cyan-900/30 shadow-2xl group">
             {/* HUD Mockup Elements */}
             <div className="absolute inset-0 flex items-center justify-center opacity-30 pointer-events-none">
                <div className="w-[80%] h-[80%] border border-cyan-500/10 flex items-center justify-center">
                    <div className="w-[70%] h-[60%] border-x-2 border-white/10"></div>
                </div>
            </div>

            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="relative">
                    <div className="w-4 h-4 border border-cyan-400 rounded-full opacity-50"></div>
                    <div className="absolute top-1/2 left-8 w-12 h-px bg-cyan-400/20"></div>
                    <div className="absolute top-1/2 right-8 w-12 h-px bg-cyan-400/20"></div>
                </div>
            </div>

            {telemetry.status === 'IDLE' && (
                <div className="absolute inset-0 flex items-center justify-center text-slate-600 font-mono text-xs font-bold uppercase tracking-[0.2em] pointer-events-none">
                    [ No Encrypted Uplink Found ]
                </div>
            )}

            {/* Smart Object Recognition Layer */}
            <AnimatePresence>
                {telemetry.detections?.map((det) => {
                    // Color coding based on proximity/threat
                    let colorClass = "border-cyan-400";
                    let bgClass = "bg-cyan-400";
                    let textClass = "text-cyan-400";
                    
                    if (det.distance < 15) {
                        colorClass = "border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.4)]";
                        bgClass = "bg-red-500";
                        textClass = "text-red-500";
                    } else if (det.distance < 30) {
                        colorClass = "border-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.3)]";
                        bgClass = "bg-amber-400";
                        textClass = "text-amber-400";
                    }

                    return (
                        <motion.div
                            key={det.id}
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ 
                                opacity: 1, 
                                scale: 1, 
                                left: `${det.box[0]}%`, 
                                top: `${det.box[1]}%`, 
                                width: `${det.box[2]}%`, 
                                height: `${det.box[3]}%` 
                            }}
                            exit={{ opacity: 0 }}
                            className={cn("absolute border-2 transition-all duration-300", colorClass)}
                        >
                            <div className={cn(
                                "absolute -top-5 left-0 px-1 py-0.5 text-[8px] font-bold text-black uppercase whitespace-nowrap flex items-center gap-1",
                                bgClass
                            )}>
                                <span>{det.label}</span>
                                <span>|</span>
                                <span>{det.distance.toFixed(1)}m</span>
                            </div>
                            
                            <div className="absolute top-0 right-0 p-1">
                                <div className={cn("w-1 h-1 rounded-full animate-ping", bgClass)}></div>
                            </div>

                            {/* Corner Accents */}
                            <div className={cn("absolute -top-1 -left-1 w-2 h-2 border-t-2 border-l-2", colorClass.split(' ')[0])}></div>
                            <div className={cn("absolute -top-1 -right-1 w-2 h-2 border-t-2 border-r-2", colorClass.split(' ')[0])}></div>
                            <div className={cn("absolute -bottom-1 -left-1 w-2 h-2 border-b-2 border-l-2", colorClass.split(' ')[0])}></div>
                            <div className={cn("absolute -bottom-1 -right-1 w-2 h-2 border-b-2 border-r-2", colorClass.split(' ')[0])}></div>
                            
                            <div className={cn("absolute inset-0 flex items-center justify-center opacity-20 text-[6px] font-mono", textClass)}>
                                {(det.confidence * 100).toFixed(0)}% MATCH
                            </div>
                        </motion.div>
                    );
                })}
            </AnimatePresence>

            <div className="absolute top-4 left-4 flex flex-col gap-1">
                <div className="flex gap-2">
                    <div className="bg-red-600 text-white px-2 py-0.5 rounded text-[10px] font-bold animate-pulse">● LIVE REC</div>
                    <div className="bg-black/50 backdrop-blur-md text-white px-2 py-0.5 rounded text-[10px] font-mono tracking-tighter">00:15:42:04</div>
                </div>
                <div className="flex flex-col mt-1">
                    <div className="flex gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]"></div>
                        <span className="text-[10px] text-emerald-500 font-bold uppercase tracking-tighter">Uplink 4K_60FPS</span>
                    </div>
                </div>
            </div>

            <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2">
                <div className="flex gap-2">
                    <div className="bg-black/50 backdrop-blur-md px-2 py-1 rounded border border-white/5 flex items-center gap-2">
                        <span className="text-[9px] text-slate-500 uppercase font-mono">GIMBAL</span>
                        <span className={cn("text-[9px] font-bold uppercase", telemetry.calibration.gimbal === 'READY' ? 'text-emerald-400' : 'text-amber-400')}>
                            {telemetry.calibration.gimbal}
                        </span>
                    </div>
                </div>
                <div className="flex gap-2">
                    <button className="bg-black/60 hover:bg-cyan-500/20 backdrop-blur-md p-2 rounded border border-white/5 text-white transition-all">
                        <Video size={16} />
                    </button>
                    <button className="bg-black/60 hover:bg-cyan-500/20 backdrop-blur-md p-2 rounded border border-white/5 text-white transition-all">
                        <Settings size={16} />
                    </button>
                </div>
            </div>
        </div>
        
        <div className="grid grid-cols-3 gap-2">
            <button className="bg-black/40 border border-white/5 p-3 rounded text-slate-400 text-[10px] uppercase font-bold tracking-widest hover:text-cyan-400 hover:border-cyan-500/30 transition-all">Capture Still</button>
            <button className="bg-black/40 border border-white/5 p-3 rounded text-slate-400 text-[10px] uppercase font-bold tracking-widest hover:text-emerald-400 hover:border-emerald-500/30 transition-all">Thermal Overlay</button>
            <button className="bg-black/40 border border-white/5 p-3 rounded text-slate-400 text-[10px] uppercase font-bold tracking-widest hover:text-orange-400 hover:border-orange-500/30 transition-all">Object Filter</button>
        </div>
    </div>
);

const CalibrationTab = ({ telemetry, onCommand }: { telemetry: Telemetry, onCommand: (type: string, payload?: any) => void }) => {
    const isCalibrating = telemetry.calibration.progress > 0;

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 h-full">
            <div className="lg:col-span-2 bg-black/20 border border-white/5 p-6 rounded-lg">
                <div className="flex items-center gap-2 mb-6">
                    <Navigation className="text-cyan-400" />
                    <h3 className="text-xs font-bold uppercase tracking-widest text-slate-200">Flight Controller Calibration</h3>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-4">
                        <div className="flex items-center justify-between p-3 bg-white/5 rounded border border-white/5">
                            <div className="flex flex-col">
                                <span className="text-[10px] font-bold text-slate-500 uppercase">IMU Status</span>
                                <span className={cn("text-xs font-mono font-bold", telemetry.calibration.imu === 'CALIBRATED' ? "text-emerald-400" : "text-amber-400")}>
                                    {telemetry.calibration.imu}
                                </span>
                            </div>
                            <button 
                                disabled={isCalibrating || telemetry.status !== 'IDLE'}
                                onClick={() => onCommand('CALIBRATE_IMU')}
                                className="bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white text-[10px] font-bold uppercase px-3 py-1.5 rounded transition-all"
                            >
                                Calibrate
                            </button>
                        </div>

                        <div className="flex items-center justify-between p-3 bg-white/5 rounded border border-white/5">
                            <div className="flex flex-col">
                                <span className="text-[10px] font-bold text-slate-500 uppercase">Compass Calibration</span>
                                <span className={cn("text-xs font-mono font-bold", telemetry.calibration.compass === 'CALIBRATED' ? "text-emerald-400" : "text-amber-400")}>
                                    {telemetry.calibration.compass}
                                </span>
                            </div>
                            <button 
                                disabled={isCalibrating || telemetry.status !== 'IDLE'}
                                onClick={() => onCommand('CALIBRATE_COMPASS')}
                                className="bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white text-[10px] font-bold uppercase px-3 py-1.5 rounded transition-all"
                            >
                                Calibrate
                            </button>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="flex items-center justify-between p-3 bg-white/5 rounded border border-white/5">
                            <div className="flex flex-col">
                                <span className="text-[10px] font-bold text-slate-500 uppercase">Gimbal Alignment</span>
                                <span className={cn("text-xs font-mono font-bold", telemetry.calibration.gimbal === 'READY' ? "text-emerald-400" : "text-amber-400")}>
                                    {telemetry.calibration.gimbal}
                                </span>
                            </div>
                            <button 
                                disabled={isCalibrating || telemetry.status !== 'IDLE'}
                                onClick={() => onCommand('CALIBRATE_GIMBAL')}
                                className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-[10px] font-bold uppercase px-3 py-1.5 rounded transition-all"
                            >
                                Sync Alignment
                            </button>
                        </div>

                        <div className="p-3 bg-white/5 rounded border border-white/5">
                             <div className="flex justify-between items-center mb-1">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">GPS Calibration Status</span>
                                <span className={cn("text-[10px] font-mono font-bold", telemetry.calibration.gps === 'CALIBRATED' ? "text-emerald-400" : "text-amber-400")}>
                                    {telemetry.calibration.gps}
                                </span>
                            </div>
                            <div className="flex gap-2 items-center mt-2">
                                <div className="flex-1">
                                     <div className="flex justify-between text-[8px] font-mono mb-1">
                                        <span className="text-slate-500">{telemetry.gps.satellites} SATS</span>
                                        <span className="text-slate-500">{telemetry.gps.hdop} HDOP</span>
                                     </div>
                                     <div className="flex gap-1">
                                        {[1, 2, 3, 4, 5].map(i => (
                                            <div key={i} className={cn("h-1 flex-1 rounded-full", i <= 4 ? "bg-emerald-500" : "bg-white/10")}></div>
                                        ))}
                                    </div>
                                </div>
                                <button 
                                    disabled={isCalibrating || telemetry.status !== 'IDLE'}
                                    onClick={() => onCommand('CALIBRATE_GPS')}
                                    className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[9px] font-bold uppercase px-3 py-1.5 rounded transition-all"
                                >
                                    Calibrate GPS
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {isCalibrating && (
                    <div className="mt-6">
                        <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] text-cyan-400 font-bold uppercase animate-pulse">Hardware Calibration in Progress...</span>
                            <span className="text-[10px] font-mono text-cyan-400">{telemetry.calibration.progress}%</span>
                        </div>
                        <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                            <motion.div 
                                animate={{ width: `${telemetry.calibration.progress}%` }}
                                className="bg-cyan-500 h-full shadow-[0_0_8px_cyan]"
                            />
                        </div>
                    </div>
                )}
            </div>

            <div className="bg-black/20 border border-white/5 p-6 rounded-lg flex flex-col gap-6">
                <div className="flex items-center gap-2">
                    <Settings className="text-slate-400" />
                    <h3 className="text-xs font-bold uppercase tracking-widest text-slate-200">Connectivity Hub</h3>
                </div>
 
                <div className="space-y-4">
                    {/* Active Connection Indicator */}
                    <div className="relative p-4 bg-white/5 rounded-xl border border-white/5 overflow-hidden">
                        <div className="absolute top-0 right-0 p-2">
                             <div className={cn(
                                "w-2 h-2 rounded-full", 
                                telemetry.connection.status === 'CONNECTED' ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
                             )}></div>
                        </div>
                        
                        <div className="flex flex-col gap-1 mb-4">
                            <span className="text-[10px] text-slate-500 uppercase font-bold tracking-widest">Active Uplink</span>
                            <div className="flex items-center gap-2">
                                {telemetry.connection.type === 'USB' ? <Signal className="text-cyan-400" size={14} /> : <Wifi className="text-emerald-400" size={14} />}
                                <span className="text-sm font-mono font-bold text-slate-200">
                                    {telemetry.connection.type} MODE
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4 border-t border-white/5 pt-4">
                            <div>
                                <span className="text-[8px] text-slate-500 uppercase block mb-1">Latency</span>
                                <span className="text-xs font-mono text-cyan-400">{telemetry.connection.latency}ms</span>
                            </div>
                            <div>
                                <span className="text-[8px] text-slate-500 uppercase block mb-1">Throughput</span>
                                <span className="text-xs font-mono text-emerald-400">{telemetry.connection.throughput.toFixed(1)} Mb/s</span>
                            </div>
                        </div>
                    </div>
 
                    <div className="grid grid-cols-2 gap-2">
                        <button 
                            onClick={() => onCommand('CONNECT_USB')}
                            className={cn(
                                "flex flex-col items-center gap-2 p-3 rounded-lg border transition-all", 
                                telemetry.connection.type === 'USB' 
                                    ? "border-cyan-500 bg-cyan-500/10 text-cyan-400" 
                                    : "border-white/5 hover:bg-white/5 text-slate-500"
                            )}
                        >
                            <Signal size={18} />
                            <span className="text-[10px] font-bold uppercase">USB-C Sync</span>
                        </button>
                        <button 
                            onClick={() => onCommand('CONNECT_WIFI')}
                            className={cn(
                                "flex flex-col items-center gap-2 p-3 rounded-lg border transition-all", 
                                telemetry.connection.type === 'WIFI' 
                                    ? "border-emerald-500 bg-emerald-500/10 text-emerald-400" 
                                    : "border-white/5 hover:bg-white/5 text-slate-500"
                            )}
                        >
                            <Wifi size={18} />
                            <span className="text-[10px] font-bold uppercase">WiFi Link</span>
                        </button>
                    </div>

                    <div className="pt-4 border-t border-white/5">
                        <div className="flex items-center justify-between mb-2">
                            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">FC Programming</h4>
                            {telemetry.isProgramming && (
                                <span className="text-[9px] text-orange-400 animate-pulse font-bold">WRITING...</span>
                            )}
                        </div>
                        
                        <div className="space-y-4">
                            <button 
                                disabled={telemetry.isProgramming || telemetry.status !== 'IDLE' || telemetry.connection.status !== 'CONNECTED'}
                                onClick={() => onCommand('PROGRAM_CONTROLLER')}
                                className={cn(
                                    "w-full py-3 rounded-lg text-xs font-bold uppercase tracking-widest transition-all",
                                    telemetry.isProgramming 
                                        ? "bg-orange-500/20 text-orange-400 border border-orange-500/30" 
                                        : "bg-slate-800 hover:bg-slate-700 text-white border border-white/10"
                                )}
                            >
                                {telemetry.isProgramming ? "Transmitting Binary..." : "Flash Flight Controller"}
                            </button>

                            {telemetry.isProgramming && (
                                <div className="space-y-1">
                                    <div className="flex justify-between text-[8px] font-mono">
                                        <span className="text-slate-500">PROGRAM_X8_VER_2.4.bin</span>
                                        <span className="text-orange-400">{telemetry.programmingProgress}%</span>
                                    </div>
                                    <div className="w-full bg-slate-800 h-1 rounded-full overflow-hidden">
                                        <motion.div 
                                            animate={{ width: `${telemetry.programmingProgress}%` }}
                                            className="bg-orange-500 h-full shadow-[0_0_8px_orange]"
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="p-3 bg-amber-500/5 rounded border border-amber-500/10">
                                <p className="text-[9px] text-amber-500/80 leading-tight">
                                    <ShieldAlert size={10} className="inline mr-1" />
                                    Warning: Connection method affects upload speed. USB-C is recommended for firmware deployment to avoid packet degradation.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const PilotingTab = ({ telemetry, onCommand }: { telemetry: Telemetry, onCommand: (type: string, payload?: any) => void }) => {
    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-full">
            {/* Virtual RC Controller */}
            <div className="bg-black/40 border border-white/5 rounded-xl p-8 flex flex-col items-center justify-center space-y-12">
                <div className="flex items-center gap-2 mb-4 self-start">
                    <Radio className="text-emerald-400" size={18} />
                    <h3 className="text-xs font-bold uppercase tracking-widest text-slate-200 text-center">Remote Controller Subsystem</h3>
                </div>

                <div className="flex justify-around w-full max-w-lg">
                    {/* Left Stick (Throttle / Yaw) */}
                    <div className="relative w-48 h-48 rounded-full bg-black/60 border-2 border-white/5 flex items-center justify-center p-4">
                        <div className="absolute inset-0 flex items-center justify-center">
                            <span className="text-[8px] text-slate-600 font-bold uppercase absolute top-4">Throttle</span>
                            <span className="text-[8px] text-slate-600 font-bold uppercase absolute bottom-4">Descent</span>
                            <span className="text-[8px] text-slate-600 font-bold uppercase absolute left-4 -rotate-90">Yaw L</span>
                            <span className="text-[8px] text-slate-600 font-bold uppercase absolute right-4 rotate-90">Yaw R</span>
                        </div>
                        <motion.div 
                            drag
                            dragConstraints={{ left: -60, right: 60, top: -60, bottom: 60 }}
                            dragElastic={0}
                            dragTransition={{ bounceStiffness: 600, bounceDamping: 20 }}
                            onDrag={(e, info) => onCommand('RC_STICK_MOVE', { lx: info.offset.x / 60, ly: -info.offset.y / 60 })}
                            onDragEnd={() => onCommand('RC_STICK_MOVE', { lx: 0, ly: 0 })}
                            className="w-16 h-16 rounded-full bg-slate-800 border-2 border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.2)] cursor-grab active:cursor-grabbing z-10"
                        />
                    </div>

                    {/* Right Stick (Pitch / Roll) */}
                    <div className="relative w-48 h-48 rounded-full bg-black/60 border-2 border-white/5 flex items-center justify-center p-4">
                        <div className="absolute inset-0 flex items-center justify-center">
                            <span className="text-[8px] text-slate-600 font-bold uppercase absolute top-4">Pitch +</span>
                            <span className="text-[8px] text-slate-600 font-bold uppercase absolute bottom-4">Pitch -</span>
                            <span className="text-[8px] text-slate-600 font-bold uppercase absolute left-4 -rotate-90">Roll L</span>
                            <span className="text-[8px] text-slate-600 font-bold uppercase absolute right-4 rotate-90">Roll R</span>
                        </div>
                        <motion.div 
                            drag
                            dragConstraints={{ left: -60, right: 60, top: -60, bottom: 60 }}
                            dragElastic={0}
                            dragTransition={{ bounceStiffness: 600, bounceDamping: 20 }}
                            onDrag={(e, info) => onCommand('RC_STICK_MOVE', { rx: info.offset.x / 60, ry: -info.offset.y / 60 })}
                            onDragEnd={() => onCommand('RC_STICK_MOVE', { rx: 0, ry: 0 })}
                            className="w-16 h-16 rounded-full bg-slate-800 border-2 border-cyan-500/50 shadow-[0_0_20px_rgba(6,182,212,0.2)] cursor-grab active:cursor-grabbing z-10"
                        />
                    </div>
                </div>

                <div className="text-center">
                    <p className="text-[9px] text-slate-500 font-mono italic">Virtual RC Stick Mapping: Mode 2</p>
                </div>
            </div>

            {/* Gimbal Controls */}
            <div className="flex flex-col gap-6">
                <div className="flex-1 bg-black/40 border border-white/5 rounded-xl p-8">
                    <div className="flex items-center gap-2 mb-8">
                        <Video className="text-purple-400" size={18} />
                        <h3 className="text-xs font-bold uppercase tracking-widest text-slate-200">Gimbal Vision Control</h3>
                    </div>

                    <div className="grid grid-cols-2 gap-8">
                        {/* Pitch Control */}
                        <div className="space-y-4">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Pitch Tilt</label>
                            <div className="flex items-center gap-4">
                                <button 
                                    onClick={() => onCommand('GIMBAL_MOVE', { pitch: 5, yaw: 0 })}
                                    className="p-3 bg-white/5 rounded border border-white/10 text-slate-400 hover:text-white hover:bg-white/10 transition-all"
                                >
                                    <ChevronUp size={16} />
                                </button>
                                <div className="flex-1 text-center font-mono text-2xl text-purple-400">
                                    {telemetry.gimbal.pitch.toFixed(0)}°
                                </div>
                                <button 
                                    onClick={() => onCommand('GIMBAL_MOVE', { pitch: -5, yaw: 0 })}
                                    className="p-3 bg-white/5 rounded border border-white/10 text-slate-400 hover:text-white hover:bg-white/10 transition-all"
                                >
                                    <ChevronDown size={16} />
                                </button>
                            </div>
                        </div>

                        {/* Yaw Control */}
                        <div className="space-y-4">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Yaw Rotation</label>
                            <div className="flex items-center gap-4">
                                <button 
                                    onClick={() => onCommand('GIMBAL_MOVE', { pitch: 0, yaw: -10 })}
                                    className="p-3 bg-white/5 rounded border border-white/10 text-slate-400 hover:text-white hover:bg-white/10 transition-all"
                                >
                                    <ChevronLeft size={16} />
                                </button>
                                <div className="flex-1 text-center font-mono text-2xl text-cyan-400">
                                    {telemetry.gimbal.yaw.toFixed(0)}°
                                </div>
                                <button 
                                    onClick={() => onCommand('GIMBAL_MOVE', { pitch: 0, yaw: 10 })}
                                    className="p-3 bg-white/5 rounded border border-white/10 text-slate-400 hover:text-white hover:bg-white/10 transition-all"
                                >
                                    <ChevronRight size={16} />
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="mt-12 flex justify-center">
                         <div className="relative w-32 h-32 rounded-full border-4 border-slate-900 overflow-hidden flex items-center justify-center">
                            <div className="absolute inset-0 bg-gradient-to-b from-transparent to-purple-500/10"></div>
                            <motion.div 
                                style={{ rotateX: telemetry.gimbal.pitch, rotateY: telemetry.gimbal.yaw }}
                                className="w-16 h-2 bg-purple-500 rounded-full shadow-[0_0_15px_rgba(168,85,247,0.5)]"
                            />
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <div className="w-px h-full bg-white/5"></div>
                                <div className="h-px w-full bg-white/5"></div>
                            </div>
                         </div>
                    </div>
                </div>

                <div className="bg-emerald-500/5 border border-emerald-500/10 p-4 rounded-xl flex items-center gap-4">
                    <ShieldCheck className="text-emerald-400" size={24} />
                    <div>
                        <p className="text-[11px] font-bold text-emerald-400 uppercase">RC Signal Optimal</p>
                        <p className="text-[10px] text-slate-500">Dual-band transmission verified. Latency: 12ms</p>
                    </div>
                    <div className="ml-auto text-[10px] font-mono text-emerald-400">98%</div>
                </div>
            </div>
        </div>
    );
};

// --- Main App ---

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [currentTime, setCurrentTime] = useState(new Date());
  
  const [telemetry, setTelemetry] = useState<Telemetry>({
    lat: 1.3521,
    lng: 103.8198,
    alt: 0,
    battery: 100,
    speed: 0,
    heading: 0,
    status: 'IDLE',
    gimbal: {
        pitch: 0,
        yaw: 0
    },
    remoteControl: {
        connected: false,
        signalStrength: 0,
        sticks: {
            lx: 0, ly: 0,
            rx: 0, ry: 0
        }
    },
    connection: {
        type: 'WIFI',
        quality: 0,
        protocol: 'MAVLink 2.0',
        status: 'DISCONNECTED',
        latency: 0,
        throughput: 0
    },
    geofence: {
        enabled: false,
        center: { lat: 1.3521, lng: 103.8198 },
        radius: 500,
        violated: false
    },
    isProgramming: false,
    programmingProgress: 0,
    missionProgress: 0,
    missionStatus: 'WAITING_FOR_ORDERS',
    waypoints: [],
    missionHistory: [],
    weather: {
        temp: 0,
        humidity: 0,
        windSpeed: 0,
        condition: 'UNKNOWN',
        forecast: []
    },
    iotSensors: {
        temp: 0,
        humidity: 0,
        airQualityIndex: 0,
        vibration: 0,
        lastSync: new Date().toISOString()
    },
    gps: {
        satellites: 0,
        hdop: 0,
        status: 'DISCONNECTED'
    },
    calibration: {
        imu: 'UNKNOWN',
        compass: 'UNKNOWN',
        gimbal: 'UNKNOWN',
        gps: 'UNKNOWN',
        progress: 0
    }
  });

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (user) {
      const newSocket = io();
      setSocket(newSocket);
      newSocket.on('telemetry', (data: Telemetry) => {
        setTelemetry(data);
      });
      return () => {
        newSocket.disconnect();
      };
    }
  }, [user]);

  const sendCommand = (type: string) => {
    socket?.emit('command', { type });
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-[#05070a] flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] bg-[size:32px_32px] opacity-10"></div>
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full relative z-10"
        >
          <div className="text-center mb-10">
            <div className="inline-flex p-4 rounded bg-cyan-500 shadow-[0_0_25px_rgba(6,182,212,0.4)] mb-8">
              <Navigation className="text-white" size={40} />
            </div>
            <h1 className="text-5xl font-black text-white mb-2 tracking-tighter uppercase italic">Aero<span className="text-cyan-400">Ops</span></h1>
            <p className="text-slate-500 font-mono text-sm tracking-widest uppercase">Autonomous Command Link</p>
          </div>
          
          <div className="bg-black/60 border border-white/10 backdrop-blur-2xl p-8 rounded shadow-2xl border-t-cyan-500/50 border-t-2">
            <div className="space-y-6">
              <button 
                onClick={() => loginWithGoogle()}
                className="w-full flex items-center justify-center gap-3 py-4 rounded bg-white text-slate-900 font-bold hover:bg-cyan-50 hover:shadow-[0_0_20px_rgba(255,255,255,0.1)] transition-all uppercase tracking-widest text-xs"
              >
                <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="Google" />
                Initialize Satellite Link
              </button>
              <div className="flex items-center gap-2">
                 <div className="flex-1 h-px bg-white/5"></div>
                 <span className="text-[10px] text-slate-600 font-mono uppercase tracking-[0.3em]">Encrypted Connection</span>
                 <div className="flex-1 h-px bg-white/5"></div>
              </div>
              <p className="text-center text-[10px] text-slate-600 leading-relaxed font-mono">
                BY INITIALIZING THIS SESSION, YOU ACKNOWLEDGE RECOGNITION OF FAA PART 107 COMPLIANCE & DJI DOCK 3 OPERATIONAL PARAMETERS.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="w-full h-screen bg-[#05070a] text-slate-100 font-sans flex overflow-hidden relative select-none">
      <AnimatePresence>
        {telemetry.battery < 20 && (
          <motion.div 
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
            className="fixed top-8 left-1/2 -translate-x-1/2 z-[100] bg-red-600 text-white px-8 py-3 rounded-full flex items-center gap-3 shadow-[0_0_30px_rgba(220,38,38,0.5)] border border-red-400"
          >
            <ShieldAlert className="animate-pulse" />
            <div className="flex flex-col">
                <span className="text-xs font-bold uppercase tracking-tighter">CRITICAL BATTERY ALERT: {telemetry.battery.toFixed(0)}%</span>
                <span className="text-[10px] opacity-80 uppercase leading-none italic font-mono">Auto-recovery landing sequence initiated.</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Control Rail */}
      <nav className="w-16 flex flex-col items-center py-6 border-r border-white/5 bg-black/40 z-20">
        <div className="mb-10">
            <div className="w-10 h-10 bg-cyan-500 rounded flex items-center justify-center shadow-[0_0_15px_rgba(6,182,212,0.5)]">
                <Navigation size={24} className="text-white" />
            </div>
        </div>
        
        <div className="flex-1 space-y-2 w-full">
            <SidebarItem icon={LayoutDashboard} label="Overview" active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} />
            <SidebarItem icon={Radio} label="Piloting" active={activeTab === 'piloting'} onClick={() => setActiveTab('piloting')} />
            <SidebarItem icon={MapIcon} label="Missions" active={activeTab === 'missions'} onClick={() => setActiveTab('missions')} />
            <SidebarItem icon={Video} label="Live Feed" active={activeTab === 'feed'} onClick={() => setActiveTab('feed')} />
            <SidebarItem icon={Navigation} label="Calibration" active={activeTab === 'calibration'} onClick={() => setActiveTab('calibration')} />
            <SidebarItem icon={Activity} label="Logs" active={activeTab === 'logs'} onClick={() => setActiveTab('logs')} />
            <SidebarItem icon={ShieldAlert} label="Alerts" active={activeTab === 'alerts'} onClick={() => setActiveTab('alerts')} />
        </div>

        <div className="mt-auto mb-4 group relative">
            <button onClick={() => logout()} className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center hover:bg-red-500/10 hover:border-red-500/50 transition-all text-slate-500 hover:text-red-500">
                <LogOut size={16} />
            </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col">
        {/* Top Header Bar */}
        <header className="h-16 flex items-center justify-between px-8 bg-black/20 border-b border-white/5">
            <div className="flex items-center space-x-6">
                <div>
                <h1 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Command Protocol</h1>
                <div className="flex items-center space-x-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></div>
                    <span className="text-emerald-400 font-mono text-sm uppercase tracking-tighter italic font-bold">AUTONOMOUS PATROL ALPHA</span>
                </div>
                </div>
                <div className="h-8 w-px bg-white/10"></div>
                <div className="hidden md:block">
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Temporal Node</div>
                    <div className="flex items-center gap-2">
                        <span className="text-slate-200 font-mono text-sm tracking-tighter uppercase whitespace-nowrap">
                            {currentTime.toLocaleTimeString([], { hour12: false })}
                        </span>
                        <span className="text-[10px] text-slate-500 font-mono uppercase">
                            {currentTime.toLocaleDateString([], { month: 'short', day: '2-digit', year: 'numeric' })}
                        </span>
                    </div>
                </div>
                <div className="h-8 w-px bg-white/10"></div>
                <div className="flex flex-col items-end">
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Gimbal Tilt</div>
                    <div className="text-[10px] text-cyan-400 font-mono">{telemetry.gimbal.pitch.toFixed(1)}°</div>
                </div>
                <div className="hidden lg:flex flex-col items-end">
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">GPS Position</div>
                    <div className="flex items-center gap-2">
                        <span className={cn("text-[10px] font-mono px-1.5 py-0.5 rounded-sm", telemetry.gps.satellites > 12 ? "bg-emerald-500/10 text-emerald-400" : "bg-amber-500/10 text-amber-400")}>
                            {telemetry.gps.satellites} SATS
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">{telemetry.gps.status}</span>
                    </div>
                </div>
                <div className="h-8 w-px bg-white/10"></div>
                <div className="hidden lg:flex flex-col items-center">
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Digital Shield</div>
                    <div className={cn(
                        "text-[10px] font-mono font-bold px-2 py-0.5 rounded",
                        !telemetry.geofence.enabled ? "text-slate-600" : (telemetry.geofence.violated ? "bg-red-500 text-white animate-pulse" : "text-emerald-500")
                    )}>
                        {!telemetry.geofence.enabled ? "OFFLINE" : (telemetry.geofence.violated ? "BREACHED" : "CONTAINED")}
                    </div>
                </div>
            </div>
            
            <div className="flex items-center space-x-8">
                <div className="text-right">
                <div className="text-[10px] text-slate-500 uppercase tracking-widest">Signal Latency</div>
                <div className="flex items-center gap-1.5 mt-1 justify-end font-mono text-xs text-cyan-400">
                    <Signal size={12} />
                    <span>24MS</span>
                </div>
                </div>
                <div className="text-right">
                <div className="text-[10px] text-slate-500 uppercase tracking-widest">METEOROLOGICAL</div>
                <div className="text-xs text-amber-400 font-bold italic uppercase">Gust: 12KM/H</div>
                </div>
                <div className="bg-slate-900/60 px-4 py-2 rounded-sm border-2 border-white/5 min-w-24">
                <div className="text-[9px] text-slate-500 uppercase tracking-[0.2em] mb-1">Battery</div>
                <div className={cn("text-xl font-mono leading-none", telemetry.battery < 20 ? "text-red-500" : "text-cyan-400")}>{telemetry.battery.toFixed(0)}%</div>
                </div>
            </div>
        </header>

        <main className="flex-1 flex p-4 space-x-4 relative overflow-hidden">
            <div className="flex-1 flex flex-col min-w-0">
                <AnimatePresence mode="wait">
                    <motion.div
                        key={activeTab}
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        className="flex-1"
                    >
                        {activeTab === 'overview' && <Overview telemetry={telemetry} />}
                        {activeTab === 'piloting' && <PilotingTab telemetry={telemetry} onCommand={sendCommand} />}
                        {activeTab === 'missions' && <MissionPlanner telemetry={telemetry} onCommand={sendCommand} />}
                        {activeTab === 'feed' && <CameraViewer telemetry={telemetry} />}
                        {activeTab === 'calibration' && <CalibrationTab telemetry={telemetry} onCommand={sendCommand} />}
                        {activeTab === 'logs' && (
                            <div className="bg-black/20 border border-white/5 rounded-lg p-8 flex flex-col items-center justify-center text-slate-600 h-full font-mono text-xs uppercase tracking-[0.3em]">
                                [ Connecting to Decrypted Archive... ]
                            </div>
                        )}
                        {activeTab === 'alerts' && (
                            <div className="space-y-3">
                                <div className="bg-red-500/5 border border-red-500/20 p-4 rounded flex items-center gap-4 border-l-4">
                                    <ShieldAlert className="text-red-500" size={24} />
                                    <div>
                                        <div className="text-red-500 font-bold uppercase text-xs tracking-widest">METEOROLOGICAL WARNING - SEVERE</div>
                                        <div className="text-[11px] text-slate-500 font-mono mt-1">Sustained wind gusts at mission altitude exceed safety envelope of 12m/s. Manual override suggested.</div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </motion.div>
                </AnimatePresence>
            </div>

            {/* Right Status Panel (Always Visible) */}
            <aside className="w-72 flex flex-col space-y-4 shrink-0">
                <div className="bg-black/40 border border-white/5 p-4 rounded flex-1 flex flex-col">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest px-2 border-l-2 border-cyan-500">Live Telemetry</h3>
                        <div className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-pulse shadow-[0_0_8px_#22d3ee]"></div>
                    </div>
                    <div className="space-y-6 flex-1 overflow-y-auto">
                        <div>
                            <div className="text-[10px] text-slate-400 mb-1 font-mono">COORD_UPLINK</div>
                            <div className="font-mono text-sm tracking-tight text-slate-200">{telemetry.lat.toFixed(6)}, {telemetry.lng.toFixed(6)}</div>
                        </div>
                        <div className="grid grid-cols-2 gap-4 border-y border-white/5 py-4">
                            <div>
                                <div className="text-[10px] text-slate-400 mb-1 font-mono">VELOCITY_H</div>
                                <div className="font-mono text-sm italic">{telemetry.speed.toFixed(1)} m/s</div>
                            </div>
                            <div>
                                <div className="text-[10px] text-slate-400 mb-1 font-mono">HEADING</div>
                                <div className="font-mono text-sm text-cyan-400 italic">{telemetry.heading.toFixed(0)}°</div>
                            </div>
                        </div>
                        <div>
                            <div className="text-[10px] text-slate-400 mb-2 font-mono">DOCK_3_INTERFACE</div>
                            <div className="bg-black/40 border border-emerald-500/10 p-2 rounded">
                                <div className="flex justify-between text-[11px] uppercase tracking-tighter">
                                    <span className="text-slate-500">Bay Alpha</span>
                                    <span className="text-emerald-400 font-bold">Optimal</span>
                                </div>
                                <div className="w-full bg-slate-800 h-1 mt-2 overflow-hidden rounded-full">
                                    <motion.div initial={{ width: 0 }} animate={{ width: '100%' }} className="bg-emerald-500 h-full"></motion.div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="bg-black/40 border border-white/5 p-4 rounded h-48 flex flex-col">
                    <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-4 font-mono px-2 border-l-2 border-slate-700">Mission Queue</h3>
                    <div className="space-y-3 overflow-y-auto flex-1 text-xs">
                        <div className="flex items-center space-x-3 opacity-40">
                             <div className="w-4 h-4 rounded-full border border-emerald-500/50 flex items-center justify-center text-[8px] text-emerald-500 font-bold">✓</div>
                             <span className="text-slate-500 line-through tracking-tight font-mono">ZONE_A_TAKEOFF</span>
                        </div>
                        <div className="flex items-center space-x-3">
                             <div className="w-4 h-4 rounded-full border border-cyan-500 flex items-center justify-center text-[8px] text-cyan-500 font-bold">02</div>
                             <span className="text-cyan-400 font-bold tracking-tight font-mono italic">SECTOR_7_SURVEILLANCE</span>
                        </div>
                        <div className="flex items-center space-x-3 opacity-60">
                             <div className="w-4 h-4 rounded-full border border-slate-700 flex items-center justify-center text-[8px] text-slate-500 font-bold font-mono">03</div>
                             <span className="text-slate-400 tracking-tight font-mono">NORTH_PERIMETER_SWEEP</span>
                        </div>
                    </div>
                </div>
            </aside>
        </main>

        <footer className="h-32 bg-black/40 border-t border-white/5 flex p-4 space-x-4">
            <div className="w-60 h-full bg-black/40 border border-white/10 relative overflow-hidden shrink-0 group">
                <div className="absolute inset-0 bg-[radial-gradient(#06b6d4_0.5px,transparent_0.5px)] bg-[size:12px_12px] opacity-10"></div>
                <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-16 h-16 border border-cyan-500/20 rounded-full animate-[spin_10s_linear_infinite]"></div>
                    <div className="absolute w-1 h-1 bg-cyan-400 rounded-full shadow-[0_0_8px_#22d3ee]"></div>
                </div>
                <span className="absolute bottom-1 right-2 text-[7px] text-slate-600 font-mono font-bold">GEO_LINK v3.4</span>
            </div>
            <div className="flex-1 bg-black/40 border border-white/5 rounded p-3 font-mono text-[10px] text-slate-500 overflow-y-auto space-y-1">
                <div className="text-emerald-500/70">[{new Date().toLocaleTimeString()}] UPLINK ESTABLISHED. HANDSHAKE 0xFF12 SUCCESS.</div>
                <div className="text-emerald-500/70">[{new Date().toLocaleTimeString()}] BATTERY OPTIMIZED. THERMAL 34°C.</div>
                <div className="text-slate-400 italic">[{new Date().toLocaleTimeString()}] NAVIGATING TO WAYPOINT 02: SECTOR_7_SURVEILLANCE.</div>
                {telemetry.status === 'FLYING' && (
                    <div className="text-cyan-400">[{new Date().toLocaleTimeString()}] REAL-TIME STREAMING BUFFER ACTIVE.</div>
                )}
                {telemetry.battery < 20 && (
                    <div className="text-red-400 animate-pulse">[{new Date().toLocaleTimeString()}] CAUTION: LOW VOLTAGE DETECTED. AUTO-DOCK READY.</div>
                )}
            </div>
        </footer>
      </div>
    </div>
  );
}

