export function numberWithCommas(x) {
  return x.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

// 75 -> "1 min", 7500 -> "2 h 5 min"
export function duration(seconds) {
  if(seconds < 60) return `${seconds} s`;

  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
