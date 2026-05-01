const StatCard = ({ icon: Icon, title, value, subtext, gradient = 'from-blue-500 to-purple-600' }) => {
  return (
    <div className="glass-card group hover:shadow-2xl transition-all duration-300 transform hover:scale-105">
      <div className="flex items-start justify-between mb-4">
        <div>
          <p className="text-white/70 text-sm font-medium mb-1">{title}</p>
          <p className="text-4xl font-bold text-white">{value}</p>
          {subtext && <p className="text-white/60 text-xs mt-2">{subtext}</p>}
        </div>
        <div className={`w-14 h-14 bg-gradient-to-r ${gradient} rounded-lg flex items-center justify-center shadow-lg group-hover:shadow-2xl transition-all duration-300`}>
          {Icon && <Icon className="w-7 h-7 text-white" />}
        </div>
      </div>
      <div className="pt-4 border-t border-white/10">
        <p className="text-blue-400/80 text-xs font-semibold flex items-center gap-1">
          <span className="w-1.5 h-1.5 bg-green-400 rounded-full"></span>
          Active
        </p>
      </div>
    </div>
  );
};

export default StatCard;
