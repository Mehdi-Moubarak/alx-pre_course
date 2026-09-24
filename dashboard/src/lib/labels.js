export const ALERT_TYPES = {
  meter_off_movement: { label: 'Compteur éteint en déplacement', short: 'Compteur éteint', icon: '🚫' },
  meter_off_mid_trip: { label: 'Compteur coupé en course', short: 'Coupé en course', icon: '✂️' },
  data_gap: { label: 'Coupure de données', short: 'Coupure', icon: '📡' },
  low_fare: { label: 'Montant anormalement bas', short: 'Prix trop bas', icon: '📉' },
};

export const SEVERITY = {
  high: { label: 'Critique', className: 'bg-red-100 text-red-800 ring-1 ring-red-200', icon: '▲' },
  medium: { label: 'À vérifier', className: 'bg-orange-100 text-orange-800 ring-1 ring-orange-200', icon: '●' },
  low: { label: 'Info', className: 'bg-stone-100 text-stone-700 ring-1 ring-stone-200', icon: '○' },
};

// Couleurs catégorielles (ordre fixe, validé daltonisme) pour les taxis dans les graphiques.
export const SERIES = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#4a3aa7', '#e34948'];

// Statut compteur sur la carte (toujours accompagné d'un libellé).
export const METER = {
  occupied: { label: 'Occupé', color: '#0ca30c' },
  free: { label: 'Libre', color: '#2a78d6' },
  offline: { label: 'Hors ligne', color: '#898781' },
};
