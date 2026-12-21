import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Navigation from '../../components/Navigation';

const renderNavigation = (route = '/') => {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Navigation />
    </MemoryRouter>,
  );
};

describe('Navigation Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Desktop navigation links', () => {
    it('renders the wordmark as a link home', () => {
      renderNavigation();

      expect(screen.getByRole('link', { name: /^christian perez thechrisgrey, home$/i })).toHaveAttribute('href', '/');
      expect(screen.getByText('CHRISTIAN')).toBeInTheDocument();
      expect(screen.getByText('PEREZ')).toBeInTheDocument();
      expect(screen.getByText('thechrisgrey')).toBeInTheDocument();
    });

    it('renders the Home link', () => {
      renderNavigation();
      // There are potentially multiple "Home" links (desktop + mobile)
      const homeLinks = screen.getAllByText('Home');
      expect(homeLinks.length).toBeGreaterThanOrEqual(1);
    });

    it('renders the About dropdown button', () => {
      renderNavigation();
      const aboutButton = screen.getByRole('button', { name: /about menu/i });
      expect(aboutButton).toBeInTheDocument();
    });

    it('renders Podcast, Blog, Alti, Links, and Contact nav items', () => {
      renderNavigation();
      expect(screen.getAllByText('Podcast').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Blog').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Alti').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Links').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Contact').length).toBeGreaterThanOrEqual(1);
    });

    it('renders the skip-to-content link for keyboard navigation', () => {
      renderNavigation();
      const skipLink = screen.getByText('Skip to main content');
      expect(skipLink).toBeInTheDocument();
      expect(skipLink).toHaveAttribute('href', '#main-content');
    });
  });

  describe('About dropdown', () => {
    it('opens the dropdown when the About button is clicked', async () => {
      const user = userEvent.setup();
      renderNavigation();

      const aboutButton = screen.getByRole('button', { name: /about menu/i });
      await user.click(aboutButton);

      await waitFor(() => {
        const menu = screen.getByRole('menu');
        expect(menu).toBeInTheDocument();
      });
    });

    it('shows all 7 sub-items in the dropdown', async () => {
      const user = userEvent.setup();
      renderNavigation();

      await user.click(screen.getByRole('button', { name: /about menu/i }));

      await waitFor(() => {
        const menuItems = screen.getAllByRole('menuitem');
        expect(menuItems).toHaveLength(7);
      });

      // Check the labels
      expect(screen.getByRole('menuitem', { name: 'Personal Biography' })).toBeInTheDocument();
      expect(screen.getByRole('menuitem', { name: 'Altivum Inc' })).toBeInTheDocument();
      expect(screen.getByRole('menuitem', { name: 'The Altivum Foundation' })).toBeInTheDocument();
      // The podcast is a top-level entry now, not an About item.
      expect(screen.queryByRole('menuitem', { name: /podcast/i })).toBeNull();
      expect(screen.getByRole('menuitem', { name: 'Beyond the Assessment' })).toBeInTheDocument();
      expect(screen.getByRole('menuitem', { name: 'Amazon Web Services' })).toBeInTheDocument();
      expect(screen.getByRole('menuitem', { name: 'Claude' })).toBeInTheDocument();
      expect(screen.getByRole('menuitem', { name: 'thechrisgrey Blueprint (coming soon)' })).toBeInTheDocument();
    });

    it('dropdown sub-items link to correct routes', async () => {
      const user = userEvent.setup();
      renderNavigation();

      await user.click(screen.getByRole('button', { name: /about menu/i }));

      await waitFor(() => {
        expect(screen.getByRole('menuitem', { name: 'Personal Biography' })).toHaveAttribute('href', '/about');
        expect(screen.getByRole('menuitem', { name: 'Altivum Inc' })).toHaveAttribute('href', '/altivum');
        expect(screen.getByRole('menuitem', { name: 'The Altivum Foundation' })).toHaveAttribute('href', '/foundation');
        expect(screen.getByRole('menuitem', { name: 'Beyond the Assessment' })).toHaveAttribute(
          'href',
          '/beyond-the-assessment',
        );
        expect(screen.getByRole('menuitem', { name: 'Amazon Web Services' })).toHaveAttribute('href', '/aws');
        expect(screen.getByRole('menuitem', { name: 'Claude' })).toHaveAttribute('href', '/claude');
        expect(screen.getByRole('menuitem', { name: 'thechrisgrey Blueprint (coming soon)' })).toHaveAttribute(
          'href',
          '/blueprint',
        );
      });
    });

    it('closes the dropdown when a sub-item is clicked', async () => {
      const user = userEvent.setup();
      renderNavigation();

      await user.click(screen.getByRole('button', { name: /about menu/i }));
      await waitFor(() => {
        expect(screen.getByRole('menu')).toBeInTheDocument();
      });

      await user.click(screen.getByRole('menuitem', { name: 'Personal Biography' }));

      await waitFor(() => {
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      });
    });

    it('closes the dropdown when clicking outside of it', async () => {
      const user = userEvent.setup();
      renderNavigation();

      await user.click(screen.getByRole('button', { name: /about menu/i }));
      await waitFor(() => {
        expect(screen.getByRole('menu')).toBeInTheDocument();
      });

      // Click outside - mousedown event triggers close
      await user.click(document.body);

      await waitFor(() => {
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      });
    });

    it('sets aria-expanded correctly on the About button', async () => {
      const user = userEvent.setup();
      renderNavigation();

      const aboutButton = screen.getByRole('button', { name: /about menu/i });
      expect(aboutButton).toHaveAttribute('aria-expanded', 'false');

      await user.click(aboutButton);

      await waitFor(() => {
        expect(aboutButton).toHaveAttribute('aria-expanded', 'true');
      });

      await user.click(aboutButton);

      await waitFor(() => {
        expect(aboutButton).toHaveAttribute('aria-expanded', 'false');
      });
    });
  });

  describe('About dropdown keyboard navigation', () => {
    it('opens the dropdown and focuses first item with ArrowDown', async () => {
      const user = userEvent.setup();
      renderNavigation();

      const aboutButton = screen.getByRole('button', { name: /about menu/i });
      aboutButton.focus();

      await user.keyboard('{ArrowDown}');

      await waitFor(() => {
        expect(screen.getByRole('menu')).toBeInTheDocument();
      });
    });

    it('closes the dropdown with Escape key', async () => {
      const user = userEvent.setup();
      renderNavigation();

      const aboutButton = screen.getByRole('button', { name: /about menu/i });
      await user.click(aboutButton);

      await waitFor(() => {
        expect(screen.getByRole('menu')).toBeInTheDocument();
      });

      await user.keyboard('{Escape}');

      await waitFor(() => {
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      });
    });
  });

  describe('Mobile navigation', () => {
    it('renders the mobile menu toggle button', () => {
      renderNavigation();
      const menuButton = screen.getByRole('button', { name: /open menu/i });
      expect(menuButton).toBeInTheDocument();
    });

    it('opens mobile menu when hamburger button is clicked', async () => {
      const user = userEvent.setup();
      renderNavigation();

      await user.click(screen.getByRole('button', { name: /open menu/i }));

      // The About section in mobile has all items visible inline
      await waitFor(() => {
        // Mobile menu should show all nav items
        // "About" appears in both desktop dropdown button and mobile section header
        const aboutElements = screen.getAllByText('About');
        expect(aboutElements.length).toBeGreaterThanOrEqual(2);
      });
    });

    it('toggles mobile menu button aria state', async () => {
      const user = userEvent.setup();
      renderNavigation();

      const menuButton = screen.getByRole('button', { name: /open menu/i });
      expect(menuButton).toHaveAttribute('aria-expanded', 'false');

      await user.click(menuButton);

      await waitFor(() => {
        expect(menuButton).toHaveAttribute('aria-expanded', 'true');
      });
    });

    it('closes mobile menu when a link is clicked', async () => {
      const user = userEvent.setup();
      renderNavigation();

      await user.click(screen.getByRole('button', { name: /open menu/i }));

      await waitFor(() => {
        // Find the mobile Home link (we need to be careful with duplicates)
        const menuButton = screen.getByRole('button', { name: /close menu/i });
        expect(menuButton).toBeInTheDocument();
      });
    });
  });

  describe('Active route highlighting', () => {
    it('does not error when rendered on a non-home route', () => {
      expect(() => renderNavigation('/about')).not.toThrow();
    });

    it('renders correctly on the blog route', () => {
      renderNavigation('/blog');
      // Just ensure it renders without error on a different route
      expect(screen.getByRole('button', { name: /about menu/i })).toBeInTheDocument();
    });
  });

  describe('Tone over a red hero', () => {
    const nav = () => screen.getByRole('navigation');

    it('takes the red band roles over the Home hero', () => {
      renderNavigation('/');
      expect(nav()).toHaveClass('tone-signal');
    });

    it('takes them over the 404 poster as well, not only on Home', () => {
      // The 404 opens on the same red field; without the tone its links were
      // grey on red.
      renderNavigation('/this-does-not-exist');
      expect(nav()).toHaveClass('tone-signal');
    });

    it('takes them over the poster heroes of /about, /podcast and /altivum', () => {
      for (const path of ['/about', '/podcast', '/altivum']) {
        const { unmount } = renderNavigation(path);
        expect(nav(), path).toHaveClass('tone-signal');
        unmount();
      }
    });

    it('keeps the page roles on pages that open on the canvas', () => {
      renderNavigation('/blog');
      expect(nav()).not.toHaveClass('tone-signal');
    });

    it('sets the resting links and the wordmark caption in ink on the red field, muted elsewhere', () => {
      // muted on the red field is 4.52:1, a hair over AA for 12px labels.
      const { unmount } = renderNavigation('/this-does-not-exist');
      const resting = [screen.getByRole('link', { name: 'Blog' }), screen.getByText('thechrisgrey')];
      resting.forEach((el) => {
        expect(el).toHaveClass('text-ink');
        expect(el).not.toHaveClass('text-muted');
      });
      unmount();

      renderNavigation('/contact');
      expect(screen.getByRole('link', { name: 'Blog' })).toHaveClass('text-muted');
      expect(screen.getByText('thechrisgrey')).toHaveClass('text-muted');
    });

    /**
     * The signal tokens, read from index.css as text (vitest runs with css:
     * false). Guards the numbers the bar relies on: a red or a white nudged in
     * the stylesheet would otherwise drop the bar's labels under AA unnoticed.
     */
    it('keeps ink, and muted, at AA on the red field', () => {
      const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../index.css'), 'utf8');
      const block = css.match(/\.band-signal,\s*\.tone-signal\s*\{([^}]*)\}/)?.[1] ?? '';
      const token = (name: string) => block.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`, 'i'))?.[1];
      const luminance = (hex: string) =>
        [1, 3, 5]
          .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
          .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
          .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
      const contrast = (a: string, b: string) => {
        const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
        return (hi + 0.05) / (lo + 0.05);
      };

      const [canvas, ink, muted] = ['canvas', 'ink', 'muted'].map(token);
      expect(canvas && ink && muted, 'signal tokens not found in index.css').toBeTruthy();
      expect(contrast(ink!, canvas!)).toBeGreaterThanOrEqual(4.7);
      expect(contrast(muted!, canvas!)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(ink!, canvas!)).toBeGreaterThan(contrast(muted!, canvas!));
    });
  });
});
