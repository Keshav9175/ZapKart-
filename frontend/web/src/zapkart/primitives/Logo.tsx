import type { ImgHTMLAttributes } from 'react';
import logo from '../../assets/zapkart-logo.svg';
import mark from '../../assets/zapkart-mark.svg';
import { cx } from '../core/utils';

export interface LogoProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'height' | 'width'> {
  /** full (default): mark and name · mark: the symbol alone, for tight spaces. */
  variant?: 'full' | 'mark';
  /** sm 16 · md 20 (default) · lg 28 px tall. */
  size?: 'sm' | 'md' | 'lg';
}

/** The ZapKart logo. Set `alt=""` when the parent link already names the destination. */
export function Logo({ variant = 'full', size = 'md', alt = 'ZapKart', className, ...rest }: LogoProps) {
  return <img src={variant === 'mark' ? mark : logo} alt={alt} className={cx('mn-brand', `mn-brand--${size}`, className)} {...rest} />;
}
