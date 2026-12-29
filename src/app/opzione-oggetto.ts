export interface OpzioneOggetto {
  id: number;
  id_campo: number;
  campo: string;
  tipo: 'N' | 'O' | 'A' | 'L' | null;
  valore: number;
  valore_etichetta: string | null;
  testo: string;
}

export function valoreOpzione(opzione: OpzioneOggetto): string | number {
  if (opzione.tipo === 'A') return 'Sì';
  if (opzione.tipo === 'L') return opzione.valore_etichetta ?? 'Valore non disponibile';
  return opzione.valore;
}
