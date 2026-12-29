/** The planning clock and the window every Convergence screen opens its extra pages in. */
import type { ReactNode } from 'react';
import { Sheet } from '../../ui/Frame';
import { RULES } from '../core/match';
import { SHORT } from '../core/pace';
import type { Settings } from '../save/save';

export const prepSeconds = (s: Settings, short = false) =>
  s.prepTimer === 'off' ? 0 : (s.prepTimer === 'long' ? 2 : 1) * (short ? SHORT.prepSeconds : RULES.prepSeconds);

export const Modal = ({
  title,
  kicker,
  sub,
  onClose,
  children,
  size = 'l',
  actions,
  className = '',
  closeTestId,
  bare,
}: {
  title: string;
  kicker?: ReactNode;
  sub?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  size?: 's' | 'm' | 'l' | 'xl';
  actions?: ReactNode;
  className?: string;
  closeTestId?: string;
  bare?: boolean;
}) => (
  <Sheet
    title={title}
    kicker={kicker}
    sub={sub}
    onClose={onClose}
    size={size}
    actions={actions}
    className={`cv-win ${className}`}
    scrimClass="cv-layer"
    closeTestId={closeTestId}
    bare={bare}
  >
    {children}
  </Sheet>
);
/** One painting as large as the screen allows. */
export const Viewer = ({ title, src, onClose, closeTestId }: { title: string; src: string; onClose: () => void; closeTestId?: string }) => (
  <Modal title={title} onClose={onClose} className="cv-viewer" bare closeTestId={closeTestId}>
    <img src={src} alt={title} draggable={false} />
    <h2>{title}</h2>
  </Modal>
);
