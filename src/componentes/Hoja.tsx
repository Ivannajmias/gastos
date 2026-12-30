import type { ReactNode } from 'react';

/** Panel que sube desde abajo. Se cierra tocando afuera. */
export function Hoja({ alCerrar, children }: { alCerrar: () => void; children: ReactNode }) {
  return (
    <div className="fondo" onClick={alCerrar}>
      <div className="hoja" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
