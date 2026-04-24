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
  Square,
  Anchor,
  User as UserIcon,
  ChevronRight,
  Wifi,
  Signal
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
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet';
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

interface Telemetry {
  lat: number;
  lng: number;
  alt: number;
  battery: number;
  speed: number;
  heading: number;
  status: string;
  weather: Weather;
  iotSensors: IoTSensors;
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

const MissionPlanner = ({ telemetry, onCommand }: { telemetry: Telemetry, onCommand: (type: string) => void }) => {
  return (
    <div className="flex flex-col gap-4 h-full">
      <div className="flex justify-between items-center bg-black/40 p-4 rounded-lg border border-white/5">
        <div className="flex items-center space-x-6">
          <div>
            <h1 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Docking Status</h1>
            <div className="flex items-center space-x-2">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></div>
              <span className="text-emerald-400 font-mono text-xs uppercase">{telemetry.status}</span>
            </div>
          </div>
          <div className="h-8 w-px bg-white/10"></div>
          <div>
            <h1 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Weather Advisory</h1>
            <div className="flex items-center gap-2">
                <span className={cn("text-[10px] font-bold uppercase py-0.5 px-1.5 rounded-sm", telemetry.weather.windSpeed > 10 ? "bg-red-500 text-white" : "bg-emerald-500/20 text-emerald-400")}>
                    {telemetry.weather.windSpeed > 10 ? "CAUTION: HIGH WIND" : "SAFE: OPTIMAL"}
                </span>
                <span className="text-slate-400 font-mono text-[10px]">{telemetry.weather.temp}°C / {telemetry.weather.humidity}% Hum.</span>
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          {telemetry.status === 'IDLE' ? (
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
          <button 
            onClick={() => onCommand('DOCK')}
            className="px-6 py-2 bg-slate-800 hover:bg-slate-700 border border-white/10 text-white rounded-full text-xs font-bold uppercase tracking-widest transition-all"
          >
            Return Home
          </button>
        </div>
      </div>

      <div className="flex-1 rounded-lg overflow-hidden border border-cyan-900/30 relative z-0 shadow-2xl">
        <MapContainer center={[telemetry.lat, telemetry.lng]} zoom={15} style={{ height: '100%', width: '100%' }}>
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          />
          <Marker position={[telemetry.lat, telemetry.lng]} />
        </MapContainer>
      </div>
    </div>
  );
};

const CameraViewer = () => (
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

            <div className="absolute inset-0 flex items-center justify-center text-slate-600 font-mono text-xs font-bold uppercase tracking-[0.2em] pointer-events-none">
                [ No Encrypted Uplink Found ]
            </div>

            {/* Object Recognition Hooks */}
            <div className="absolute top-1/4 right-1/4">
                <div className="border-2 border-cyan-400 w-32 h-20 relative flex flex-col justify-end p-1">
                    <span className="text-[9px] bg-cyan-400 text-black px-1 absolute -top-4 left-0 uppercase font-bold">VEHICLE [98%]</span>
                    <div className="absolute top-0 right-0 p-1"><div className="w-1 h-1 bg-cyan-400 rounded-full animate-ping"></div></div>
                </div>
            </div>
            
            <div className="absolute bottom-1/4 left-1/3">
                <div className="border-2 border-amber-400 w-24 h-40 relative flex flex-col justify-end p-1">
                    <span className="text-[9px] bg-amber-400 text-black px-1 absolute -top-4 left-0 uppercase font-bold">PERSON [87%]</span>
                </div>
            </div>

            <div className="absolute top-4 left-4 flex flex-col gap-1">
                <div className="flex gap-2">
                    <div className="bg-red-600 text-white px-2 py-0.5 rounded text-[10px] font-bold animate-pulse">● LIVE REC</div>
                    <div className="bg-black/50 backdrop-blur-md text-white px-2 py-0.5 rounded text-[10px] font-mono tracking-tighter">00:15:42:04</div>
                </div>
            </div>

            <div className="absolute bottom-4 right-4 flex gap-2">
                <button className="bg-black/60 hover:bg-cyan-500/20 backdrop-blur-md p-2 rounded border border-white/5 text-white transition-all">
                    <Video size={16} />
                </button>
                <button className="bg-black/60 hover:bg-cyan-500/20 backdrop-blur-md p-2 rounded border border-white/5 text-white transition-all">
                    <Settings size={16} />
                </button>
            </div>
        </div>
        
        <div className="grid grid-cols-3 gap-2">
            <button className="bg-black/40 border border-white/5 p-3 rounded text-slate-400 text-[10px] uppercase font-bold tracking-widest hover:text-cyan-400 hover:border-cyan-500/30 transition-all">Capture Still</button>
            <button className="bg-black/40 border border-white/5 p-3 rounded text-slate-400 text-[10px] uppercase font-bold tracking-widest hover:text-emerald-400 hover:border-emerald-500/30 transition-all">Thermal Overlay</button>
            <button className="bg-black/40 border border-white/5 p-3 rounded text-slate-400 text-[10px] uppercase font-bold tracking-widest hover:text-orange-400 hover:border-orange-500/30 transition-all">Object Filter</button>
        </div>
    </div>
);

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
      {/* Control Rail */}
      <nav className="w-16 flex flex-col items-center py-6 border-r border-white/5 bg-black/40 z-20">
        <div className="mb-10">
            <div className="w-10 h-10 bg-cyan-500 rounded flex items-center justify-center shadow-[0_0_15px_rgba(6,182,212,0.5)]">
                <Navigation size={24} className="text-white" />
            </div>
        </div>
        
        <div className="flex-1 space-y-2 w-full">
            <SidebarItem icon={LayoutDashboard} label="Overview" active={activeTab === 'overview'} onClick={() => setActiveTab('overview')} />
            <SidebarItem icon={MapIcon} label="Missions" active={activeTab === 'missions'} onClick={() => setActiveTab('missions')} />
            <SidebarItem icon={Video} label="Live Feed" active={activeTab === 'feed'} onClick={() => setActiveTab('feed')} />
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
                        {activeTab === 'missions' && <MissionPlanner telemetry={telemetry} onCommand={sendCommand} />}
                        {activeTab === 'feed' && <CameraViewer />}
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

