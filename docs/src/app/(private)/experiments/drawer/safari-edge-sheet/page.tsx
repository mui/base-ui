import type { Metadata, Viewport } from 'next';
import { SafariEdgeSheet } from './SafariEdgeSheet';
import './experiment.css';

export const metadata: Metadata = { title: 'Mobile Safari drawer experiment' };

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function SafariEdgeSheetPage() {
  return <SafariEdgeSheet />;
}
