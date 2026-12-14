import type { ReactNode } from 'react';

export interface WelcomeResource {
  title: string;
  url: string;
  desc: string;
  icon: ReactNode;
  color: string;
  tag: string;
}

export interface WelcomeFocusPoint {
  label: string;
  title: string;
  desc: string;
  icon: ReactNode;
}
