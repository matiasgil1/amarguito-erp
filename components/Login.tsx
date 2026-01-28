
import React, { useState } from 'react';

interface LoginProps {
  onLogin: () => void;
}

const Login: React.FC<LoginProps> = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (username === 'amarguito' && password === '8163') {
      sessionStorage.setItem('auth_amarguito', 'true');
      onLogin();
    } else {
      setError(true);
      setTimeout(() => setError(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 bg-emerald-950 flex items-center justify-center p-6 z-[1000] animate-fadeIn">
      <div className="bg-white w-full max-w-sm rounded-[48px] p-10 md:p-12 shadow-2xl shadow-black/50 animate-zoomIn relative overflow-hidden">
        {/* Decoración */}
        <div className="absolute -top-10 -right-10 w-32 h-32 bg-emerald-50 rounded-full opacity-50"></div>
        
        <div className="relative z-10 text-center">
          <div className="bg-emerald-800 w-20 h-20 rounded-[28px] flex items-center justify-center mx-auto mb-8 shadow-xl shadow-emerald-900/20 rotate-12">
            <i className="fa-solid fa-leaf text-4xl text-white"></i>
          </div>
          
          <h1 className="text-3xl font-black italic tracking-tighter text-slate-800 mb-2 uppercase">Bienvenido</h1>
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] mb-10">Acceso Amarguito ERP</p>
          
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1 text-left">
              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-4">Usuario</label>
              <div className="relative">
                <i className="fa-solid fa-user absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 text-xs"></i>
                <input 
                  type="text" 
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-12 pr-6 py-4 bg-slate-50 border-none rounded-2xl outline-none font-bold text-slate-700 text-sm focus:ring-2 focus:ring-emerald-500 transition-all"
                  placeholder="amarguito"
                  required
                />
              </div>
            </div>

            <div className="space-y-1 text-left">
              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-4">Contraseña</label>
              <div className="relative">
                <i className="fa-solid fa-lock absolute left-6 top-1/2 -translate-y-1/2 text-slate-300 text-xs"></i>
                <input 
                  type="password" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-12 pr-6 py-4 bg-slate-50 border-none rounded-2xl outline-none font-bold text-slate-700 text-sm focus:ring-2 focus:ring-emerald-500 transition-all"
                  placeholder="••••"
                  required
                />
              </div>
            </div>

            {error && (
              <p className="text-[9px] font-black text-red-500 uppercase tracking-widest animate-pulse">Credenciales Incorrectas</p>
            )}

            <button 
              type="submit" 
              className="w-full py-5 bg-emerald-800 text-white rounded-[24px] font-black uppercase text-xs tracking-[0.2em] shadow-xl shadow-emerald-900/30 active:scale-95 transition-all mt-6"
            >
              Ingresar Sistema
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Login;
