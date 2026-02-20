import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NavItem } from '../../models/types';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
})
export class SidebarComponent {
  readonly navItems: NavItem[] = [
    { id: 'dashboard', label: 'Inicio', icon: '◈', route: '/dashboard' },
    { id: 'settings', label: 'Configuraci\u00f3n', icon: '⚙', route: '/settings' },
    { id: 'assets', label: 'Archivos', icon: '📁', route: '/assets' },
    { id: 'audit', label: 'Testing', icon: '▶', route: '/audit' },
    { id: 'reports', label: 'Reportes', icon: '📊', route: '/reports' },
  ];
}
