/** L'utilisateur a activé l'économie de données (Chrome, Edge, Android). */
export function savesData(navigator: Navigator): boolean {
  return (navigator as Navigator & {connection?: {saveData?: boolean}}).connection?.saveData === true;
}
