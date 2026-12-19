/**
 * Madrasa Islamia Basatpur (madrasabasatpur.com)
 * Ultra-Premium Cinematic 3D Animation, Golden Particles & Parallax Engine
 * Zero external dependencies; preserves all existing app & Supabase functionality.
 */
(function () {
  'use strict';

  const prefersReducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
  const supportsScrollTimeline = Boolean(
    window.CSS &&
    typeof window.CSS.supports === 'function' &&
    window.CSS.supports('(animation-timeline: view()) and (animation-range: entry)')
  );

  let revealObserver = null;
  const tiltBound = new WeakSet();
  const parallaxItems = [];
  let parallaxTicking = false;
  let progressTicking = false;
  const particleLoops = [];

  function syncMotionRootClass() {
    if (prefersReducedMotionQuery.matches) {
      document.documentElement.classList.remove('mib-3d-ready');
      revealAllImmediately();
      stopAllParticles();
    } else {
      document.documentElement.classList.add('mib-3d-ready');
    }
  }

  function revealAllImmediately() {
    document.querySelectorAll('[data-3d-reveal]').forEach((el) => {
      el.classList.add('is-visible');
    });
  }

  function stopAllParticles() {
    particleLoops.forEach((ctrl) => ctrl.stop());
  }

  function tagReveal(el, variant, delayMs) {
    if (!el || el.nodeType !== 1) return;
    if (el.closest('#adminModal, .modal-backdrop, .hidden, .pvc-card, .mib-skip-3d')) return;
    if (!el.matches('.mib-pvc-tilt-shell') && el.closest('.card-scale-wrapper')) return;
    if (!el.hasAttribute('data-3d-reveal')) {
      el.setAttribute('data-3d-reveal', variant || 'rise-3d');
    }
    if (typeof delayMs === 'number' && !el.style.getPropertyValue('--mib-delay')) {
      el.style.setProperty('--mib-delay', `${Math.min(delayMs, 420)}ms`);
    }
    if (revealObserver && !el.classList.contains('is-visible')) {
      revealObserver.observe(el);
    }
  }

  function enhanceButtons(root = document) {
    const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    const selectors = [
      '.hero-cta-gold',
      '.hero-cta-emerald',
      '.btn-apply-course-action',
      '.btn-guidance-course-action',
      '.gallery-filter-btn',
      '.hero-campus-tab',
      '#submitAdmissionBtn',
      '#contactInquiryForm button[type="submit"]',
      'nav a.bg-emerald-900',
      'nav a.bg-gold-gradient',
      '#frontYearlySummaryBox a[href="#admissions"]',
      'header button',
      'header a.rounded-xl',
      '#kafalat a[href="#donation"]',
      '#donation a[href*="wa.me"]',
      '#donation button'
    ];
    scope.querySelectorAll(selectors.join(', ')).forEach((btn) => {
      btn.classList.add('mib-btn-sheen');
    });
  }

  /**
   * Auto-annotate text, headings, badges, images, cards, lists, and footers across all sections.
   */
  function annotatePageElements() {
    const sectionIds = [
      'about', 'teachers', 'programs', 'kafalat', 'articles', 'library',
      'prayer', 'exam-results', 'admissions', 'gallery', 'news', 'donation', 'contact'
    ];

    sectionIds.forEach((id) => {
      const sec = document.getElementById(id);
      if (!sec) return;

      // 1. Section intro header choreography (badge -> heading -> gold divider -> subtitle)
      const headerWrap = sec.querySelector('.text-center.max-w-3xl, .text-center.max-w-2xl');
      if (headerWrap) {
        const badge = headerWrap.querySelector('.rounded-full');
        const heading = headerWrap.querySelector('h2, h3');
        const divider = headerWrap.querySelector('.w-24.h-1');
        const subtitle = headerWrap.querySelector('p');

        if (badge) tagReveal(badge, 'badge-pop', 0);
        if (heading) {
          heading.classList.add('mib-heading-3d');
          tagReveal(heading, 'text-3d', 60);
        }
        if (divider) tagReveal(divider, 'divider-grow', 110);
        if (subtitle) tagReveal(subtitle, 'text-3d', 150);
      }

      // 2. Standalone section headings & paragraphs outside centered header
      sec.querySelectorAll('h3, h4').forEach((h, i) => {
        if (h.closest('#adminModal, .modal-backdrop, .hidden, .terms-container')) return;
        h.classList.add('mib-heading-3d');
        tagReveal(h, 'text-3d', (i % 3) * 50);
      });

      sec.querySelectorAll('.bg-white > p, .bg-stone-50 > p, ul.space-y-2 > li, #about .grid.grid-cols-2 > div').forEach((node, i) => {
        if (node.closest('#adminModal, .modal-backdrop, .hidden')) return;
        tagReveal(node, 'text-3d', (i % 5) * 45);
      });

      // 3. Showcase image frames & standalone photo boxes
      sec.querySelectorAll('img').forEach((img, i) => {
        if (img.closest('#adminModal, .modal-backdrop, .hidden, .pvc-card')) return;
        const frame = img.closest('.rounded-3xl, .rounded-2xl');
        if (frame && !frame.querySelector('form, input, select')) {
          frame.classList.add('mib-photo-frame-3d');
          tagReveal(img, 'image-3d', (i % 3) * 60);
        }
      });

      // 4. Cards & containers
      const candidates = sec.querySelectorAll('.rounded-3xl, .rounded-2xl, .arch-card, .gallery-card');
      let idx = 0;
      candidates.forEach((card) => {
        if (card.closest('#adminModal, .modal-backdrop, .terms-container, form .grid, .mib-skip-3d, #frontAllStudentsGrid, #frontYearMetricsContainer')) return;
        if (card.closest('.hidden')) return;
        const rect = card.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.height < 48) return;
        if (card.matches('input, select, textarea, button, a.inline-flex')) return;

        const isTallForm = Boolean(card.querySelector('form, iframe, table'));
        const variant = isTallForm ? 'rise-3d' : (idx % 3 === 1 ? 'zoom-3d' : 'flip-up');
        tagReveal(card, variant, (idx % 4) * 60);
        idx++;

        if (!isTallForm && !card.querySelector('form, iframe') && !card.closest('.pvc-card')) {
          card.classList.add('mib-card-3d');
        }
      });
    });

    // Hero secondary showcase, archive box & stat cards
    const heroCampus = document.querySelector('#home .max-w-4xl.my-6');
    if (heroCampus) {
      const stage = heroCampus.firstElementChild;
      if (stage) stage.classList.add('mib-campus-stage');
      tagReveal(heroCampus, 'zoom-3d', 60);
    }

    const heroArchive = document.getElementById('frontYearlySummaryBox');
    if (heroArchive) tagReveal(heroArchive, 'rise-3d', 80);

    document.querySelectorAll('#home .grid.grid-cols-2.sm\\:grid-cols-4 > div').forEach((statCard, i) => {
      statCard.classList.add('mib-card-3d');
      tagReveal(statCard, 'flip-up', i * 70);
    });

    // Footer columns & headings
    document.querySelectorAll('footer h3, footer h4').forEach((h) => h.classList.add('mib-heading-3d'));
    document.querySelectorAll('footer .grid > div').forEach((col, i) => {
      tagReveal(col, 'rise-3d', i * 70);
    });

    // Student ID Card Studio panels (student-id-card.html)
    const asidePanel = document.querySelector('aside.control-panel');
    if (asidePanel) {
      tagReveal(asidePanel, 'slide-end', 50);
    }
    document.querySelectorAll('header h1, #previewTitle, aside h2').forEach((h) => h.classList.add('mib-heading-3d'));
    enhanceButtons();
    bindCardTiltHandlers();
  }

  const NO_REFADE_GRID_IDS = new Set(['frontAllStudentsGrid', 'frontYearMetricsContainer']);

  function hydrateDynamicContainer(container) {
    if (!container) return;
    const children = Array.from(container.children).filter((child) => child.nodeType === 1);
    const hasLoadingPlaceholder = Boolean(container.querySelector('.fa-spinner'));
    const alreadyHydrated = container.dataset.mibInitialHydrated === '1';
    const skipEnterAnim = alreadyHydrated || NO_REFADE_GRID_IDS.has(container.id);

    children.forEach((child, idx) => {
      if (!skipEnterAnim && !prefersReducedMotionQuery.matches && !child.dataset.mibDynDone) {
        child.dataset.mibDynDone = '1';
        child.style.setProperty('--mib-delay', `${(idx % 6) * 55}ms`);
        child.classList.add('mib-dyn-enter');
      }
      child.classList.add('is-visible');
      if (!child.querySelector('form, iframe') && !child.closest('.pvc-card')) {
        child.classList.add('mib-card-3d');
        if (finePointerQuery.matches && !prefersReducedMotionQuery.matches) {
          attachTilt(child);
        }
      }
    });

    if (children.length > 0 && !hasLoadingPlaceholder) {
      container.dataset.mibInitialHydrated = '1';
    }
    enhanceButtons(container);
  }

  function initScrollReveals() {
    if (prefersReducedMotionQuery.matches || typeof IntersectionObserver === 'undefined') {
      revealAllImmediately();
      return;
    }

    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const target = entry.target;
          target.classList.add('is-visible');
          if (target.parentElement && target.parentElement.classList.contains('mobile-swipe-grid')) {
            Array.from(target.parentElement.children).forEach((sib) => sib.classList.add('is-visible'));
          }
          revealObserver.unobserve(target);
        });
      },
      {
        threshold: 0.04,
        rootMargin: '40px 60px -15px 60px'
      }
    );

    document.querySelectorAll('[data-3d-reveal]').forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96 && rect.bottom > 0) {
        el.classList.add('is-visible');
      } else {
        revealObserver.observe(el);
      }
    });

    const dynamicGridIds = [
      'teachersGrid',
      'kafalatDirectoryGrid',
      'articlesGrid',
      'libraryBooksGrid',
      'galleryGrid',
      'newsContainer',
      'frontYearMetricsContainer',
      'frontAllStudentsGrid',
      'examResultsShowcase',
      'prayerTimesCards'
    ];
    dynamicGridIds.forEach((id) => {
      const grid = document.getElementById(id);
      if (!grid) return;
      hydrateDynamicContainer(grid);
      const mo = new MutationObserver(() => hydrateDynamicContainer(grid));
      mo.observe(grid, { childList: true });
    });

    function sweepVisibleReveals() {
      const vh = window.innerHeight || 800;
      document.querySelectorAll('[data-3d-reveal]:not(.is-visible)').forEach((el) => {
        if (el.offsetParent === null) return;
        const r = el.getBoundingClientRect();
        if (r.top <= vh + 60) {
          el.classList.add('is-visible');
          if (revealObserver) revealObserver.unobserve(el);
        }
      });
    }

    let sweepRaf = 0;
    window.addEventListener('scroll', () => {
      if (!sweepRaf) {
        sweepRaf = window.requestAnimationFrame(() => {
          sweepRaf = 0;
          sweepVisibleReveals();
        });
      }
    }, { passive: true });

    setTimeout(sweepVisibleReveals, 1600);
  }

  /**
   * Lightweight shimmering golden particle dust + star sparkles inside key dark/hero hosts.
   */
  function createParticlesOverlay(host, isCompactHeader) {
    if (!host || prefersReducedMotionQuery.matches || window.innerWidth < 768) return;
    if (host.querySelector('.mib-particles-canvas')) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'mib-particles-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    host.insertBefore(canvas, host.firstChild);

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const isMobile = window.innerWidth < 640;
    const count = isCompactHeader ? (isMobile ? 10 : 18) : (isMobile ? 20 : 38);
    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles = [];
    let rafId = 0;
    let isVisible = true;

    function makeParticle(randomY) {
      const isStar = Math.random() < 0.28;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : height + Math.random() * 24,
        r: isStar ? (1.8 + Math.random() * 1.9) : (1.0 + Math.random() * 2.1),
        vx: (Math.random() - 0.5) * 0.24,
        vy: -(0.18 + Math.random() * 0.42),
        phase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.015 + Math.random() * 0.025,
        baseAlpha: 0.28 + Math.random() * 0.52,
        isStar
      };
    }

    function resize() {
      const rect = host.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!particles.length) {
        particles = Array.from({ length: count }, () => makeParticle(true));
      }
    }

    function drawDiamondStar(x, y, radius, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = `rgba(246, 223, 140, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(0, -radius * 1.8);
      ctx.lineTo(radius * 0.45, -radius * 0.45);
      ctx.lineTo(radius * 1.8, 0);
      ctx.lineTo(radius * 0.45, radius * 0.45);
      ctx.lineTo(0, radius * 1.8);
      ctx.lineTo(-radius * 0.45, radius * 0.45);
      ctx.lineTo(-radius * 1.8, 0);
      ctx.lineTo(-radius * 0.45, -radius * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function frame() {
      rafId = 0;
      if (!isVisible || document.hidden || prefersReducedMotionQuery.matches) return;

      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.phase += p.twinkleSpeed;

        if (p.y < -12 || p.x < -12 || p.x > width + 12) {
          particles[i] = makeParticle(false);
          continue;
        }

        const alpha = Math.max(0.08, p.baseAlpha * (0.65 + 0.35 * Math.sin(p.phase)));
        if (p.isStar) {
          drawDiamondStar(p.x, p.y, p.r, alpha);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(212, 175, 55, ${alpha})`;
          ctx.fill();
        }
      }

      rafId = window.requestAnimationFrame(frame);
    }

    function start() {
      if (!rafId && isVisible && !document.hidden && !prefersReducedMotionQuery.matches) {
        rafId = window.requestAnimationFrame(frame);
      }
    }

    function stop() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    resize();
    start();

    if (typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver((entries) => {
        isVisible = Boolean(entries[0] && entries[0].isIntersecting);
        if (isVisible) start();
        else stop();
      }, { threshold: 0.01 });
      io.observe(host);
    }

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
      else start();
    });

    particleLoops.push({ start, stop });
  }

  function initGoldenParticles() {
    if (prefersReducedMotionQuery.matches) return;
    document.querySelectorAll('.mib-particles-host').forEach((host) => {
      const isHeader = host.tagName === 'HEADER';
      createParticlesOverlay(host, isHeader);
    });
  }

  function initHeroMouseParallax() {
    if (!finePointerQuery.matches || prefersReducedMotionQuery.matches) return;
    const hero = document.getElementById('home');
    if (!hero) return;

    let rafId = 0;
    let lastEvent = null;

    hero.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || prefersReducedMotionQuery.matches) return;
      lastEvent = e;
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          if (!lastEvent) return;
          const r = hero.getBoundingClientRect();
          const nx = (lastEvent.clientX - r.left) / Math.max(1, r.width) - 0.5;
          hero.style.setProperty('--mib-hero-mx', `${(nx * 22).toFixed(1)}px`);
          hero.style.setProperty('--mib-hero-mx-inv', `${(-nx * 28).toFixed(1)}px`);
        });
      }
    }, { passive: true });

    hero.addEventListener('pointerleave', () => {
      hero.style.setProperty('--mib-hero-mx', '0px');
      hero.style.setProperty('--mib-hero-mx-inv', '0px');
    }, { passive: true });
  }

  function attachTilt(el) {
    if (!el || tiltBound.has(el)) return;
    tiltBound.add(el);

    let rafId = 0;
    let lastEvent = null;

    function updateTilt() {
      rafId = 0;
      if (!lastEvent || prefersReducedMotionQuery.matches) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const x = (lastEvent.clientX - rect.left) / rect.width;
      const y = (lastEvent.clientY - rect.top) / rect.height;
      const maxDeg = el.classList.contains('mib-logo-3d-frame') ? 10 : (el.classList.contains('mib-pvc-tilt-shell') ? 6.5 : 4.4);
      const rotateY = ((x - 0.5) * maxDeg * 2).toFixed(2);
      const rotateX = (((0.5 - y) * maxDeg) * 2).toFixed(2);

      el.style.setProperty('--mib-rx', `${rotateX}deg`);
      el.style.setProperty('--mib-ry', `${rotateY}deg`);
      el.style.setProperty('--mib-mx', `${(x * 100).toFixed(1)}%`);
      el.style.setProperty('--mib-my', `${(y * 100).toFixed(1)}%`);
    }

    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || prefersReducedMotionQuery.matches) return;
      lastEvent = e;
      if (!rafId) rafId = window.requestAnimationFrame(updateTilt);
    }, { passive: true });

    el.addEventListener('pointerleave', () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      el.style.setProperty('--mib-rx', '0deg');
      el.style.setProperty('--mib-ry', '0deg');
      el.style.setProperty('--mib-mx', '50%');
      el.style.setProperty('--mib-my', '50%');
    }, { passive: true });
  }

  function bindCardTiltHandlers() {
    if (!finePointerQuery.matches || prefersReducedMotionQuery.matches) return;
    document.querySelectorAll('.mib-card-3d, .mib-pvc-tilt-shell, .mib-logo-3d-frame').forEach(attachTilt);
  }

  function initParallaxLayers() {
    if (supportsScrollTimeline || prefersReducedMotionQuery.matches) return;
    const sections = Array.from(document.querySelectorAll('.mib-parallax-section'));
    if (!sections.length) return;

    sections.forEach((sec) => {
      const lattice = sec.querySelector('.mib-islamic-lattice');
      const orbs = sec.querySelectorAll('.mib-parallax-orb');
      if (lattice || orbs.length) {
        parallaxItems.push({ sec, lattice, orbs });
      }
    });

    if (!parallaxItems.length) return;

    function updateParallax() {
      parallaxTicking = false;
      if (prefersReducedMotionQuery.matches) return;
      const vh = window.innerHeight || 800;

      parallaxItems.forEach(({ sec, lattice, orbs }) => {
        const rect = sec.getBoundingClientRect();
        if (rect.bottom < -60 || rect.top > vh + 60) return;
        const progress = (vh - rect.top) / (vh + rect.height);
        const offset = ((progress - 0.5) * 46).toFixed(1);
        const reverseOffset = ((0.5 - progress) * 36).toFixed(1);
        if (lattice) lattice.style.setProperty('--mib-parallax-y', `${offset}px`);
        orbs.forEach((orb) => orb.style.setProperty('--mib-parallax-y', `${reverseOffset}px`));
      });
    }

    window.addEventListener('scroll', () => {
      if (!parallaxTicking) {
        parallaxTicking = true;
        window.requestAnimationFrame(updateParallax);
      }
    }, { passive: true });

    updateParallax();
  }

  function initNavigationAndProgress() {
    const progressEl = document.getElementById('mibScrollProgress');
    const mainNav = document.querySelector('nav.sticky');
    const navLinks = Array.from(document.querySelectorAll('nav .hidden.lg\\:flex a[href^="#"], nav .hidden.lg\\:flex a[href^="/"]'));

    function updateScrollUI() {
      progressTicking = false;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(1, Math.max(0, window.scrollY / docHeight)) : 0;

      if (progressEl && !supportsScrollTimeline) {
        progressEl.style.setProperty('--mib-scroll-progress', pct.toFixed(4));
      }

      if (mainNav) {
        mainNav.classList.toggle('mib-nav-elevated', window.scrollY > 24);
      }

      if (navLinks.length) {
        const curPath = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
        if (curPath !== '/') {
          navLinks.forEach((link) => {
            const href = (link.getAttribute('href') || '').split('#')[0];
            link.classList.toggle('mib-nav-active', href === curPath);
          });
          return;
        }
        let activeId = 'home';
        const scrollAnchor = window.scrollY + 150;
        navLinks.forEach((link) => {
          const href = link.getAttribute('href') || '';
          const id = href.charAt(0) === '#' ? href.slice(1) : (href === '/' ? 'home' : href.slice(1));
          const target = id ? document.getElementById(id) : null;
          if (target && target.offsetTop <= scrollAnchor) {
            activeId = id;
          }
        });
        navLinks.forEach((link) => {
          const href = link.getAttribute('href') || '';
          const isMatch = href === `#${activeId}` || (activeId === 'home' && href === '/') || href === `/${activeId}`;
          link.classList.toggle('mib-nav-active', isMatch);
        });
      }
    }

    window.addEventListener('scroll', () => {
      if (!progressTicking) {
        progressTicking = true;
        window.requestAnimationFrame(updateScrollUI);
      }
    }, { passive: true });
    updateScrollUI();
  }

  function initHeroCampusFade() {
    const img = document.getElementById('heroCampusMainImg');
    if (!img) return;
    let timer = 0;
    const obs = new MutationObserver((mutations) => {
      if (prefersReducedMotionQuery.matches) return;
      if (mutations.some((m) => m.attributeName === 'src')) {
        img.classList.add('mib-img-switching');
        window.clearTimeout(timer);
        timer = window.setTimeout(() => img.classList.remove('mib-img-switching'), 260);
      }
    });
    obs.observe(img, { attributes: true, attributeFilter: ['src'] });
  }

  function initStatCounters() {
    if (prefersReducedMotionQuery.matches) return;
    const statIds = ['heroStatStudents', 'heroStatFaculty', 'heroStatHostel', 'heroStatYears'];
    const els = statIds.map((id) => document.getElementById(id)).filter(Boolean);
    if (!els.length || typeof IntersectionObserver === 'undefined') return;

    function animateValue(el) {
      if (el.dataset.mibCounted === '1') return;
      el.dataset.mibCounted = '1';

      const originalText = (el.textContent || '').trim();
      const match = originalText.match(/^(\d+)([+%]?)$/);
      if (!match) return;

      const targetNum = parseInt(match[1], 10);
      const suffix = match[2] || '';
      if (!Number.isFinite(targetNum) || targetNum <= 0) return;

      const duration = 950;
      const start = performance.now();
      let lastWritten = originalText;

      function tick(now) {
        if (el.textContent.trim() !== lastWritten) return;
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        const current = Math.max(1, Math.round(targetNum * eased));
        lastWritten = `${current}${suffix}`;
        el.textContent = lastWritten;
        if (p < 1) {
          window.requestAnimationFrame(tick);
        } else {
          el.textContent = originalText;
        }
      }
      window.requestAnimationFrame(tick);
    }

    const obs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          animateValue(entry.target);
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.35 });

    els.forEach((el) => obs.observe(el));
  }

  function initAnnouncementTicker() {
    const bar = document.getElementById('mibLiveMarqueeBar');
    const track = document.getElementById('mibTickerTrack');
    const toggleBtn = document.getElementById('mibTickerToggleBtn');
    const badgeLabel = document.getElementById('mibTickerBadgeText');
    if (!bar || !track) return;

    const localeCopy = {
      ur: {
        badge: 'تازہ ترین نوٹس',
        pauseText: 'روکیں',
        playText: 'چلائیں',
        pauseLabel: 'چلتی ہوئی خبریں روکیں',
        playLabel: 'چلتی ہوئی خبریں چلائیں',
        items: [
          { icon: 'fa-graduation-cap', text: 'تعلیمی سال 2026-27 کے نئے داخلے جاری ہیں — آن لائن فارم بھریں', href: '#admissions' },
          { icon: 'fa-bed', text: 'مستحق طلبہ کے لیے 100% مفت دار الاقامہ (ہاسٹل) و دو وقت کا معیاری طعام', href: '#about' },
          { icon: 'fa-book-quran', text: 'شعبہ تحفیظ القرآن، ناظرہ، عالمیت و جدید عصری اسکول کی معیاری تعلیم', href: '#programs' },
          { icon: 'fa-id-card', text: 'باضابطہ CR80 PVC اسٹوڈنٹ و فیکلٹی آئی ڈی کارڈ اسٹوڈیو دستیاب ہے', href: 'student-id-card.html' },
          { icon: 'fa-hand-holding-heart', text: 'کفالتِ طلبہ و زکوٰۃ تعاون کے ذریعے علمِ دین کی اشاعت میں شریک بنیں', href: '#kafalat' }
        ]
      },
      hi: {
        badge: 'नवीनतम सूचना',
        pauseText: 'रोकें',
        playText: 'चलाएँ',
        pauseLabel: 'चलते समाचार रोकें',
        playLabel: 'चलते समाचार चलाएँ',
        items: [
          { icon: 'fa-graduation-cap', text: 'शैक्षणिक सत्र 2026-27 के लिए ऑनलाइन प्रवेश प्रारंभ हैं', href: '#admissions' },
          { icon: 'fa-bed', text: 'योग्य छात्रों के लिए 100% निःशुल्क छात्रावास एवं भोजन व्यवस्था', href: '#about' },
          { icon: 'fa-book-quran', text: 'हिफ़्ज़-ए-क़ुरआन, नाज़िरा, दीनीयात व आधुनिक स्कूल शिक्षा', href: '#programs' },
          { icon: 'fa-id-card', text: 'आधिकारिक CR80 PVC छात्र एवं शिक्षक आईडी कार्ड स्टूडियो', href: 'student-id-card.html' },
          { icon: 'fa-hand-holding-heart', text: 'छात्र संरक्षण व ज़कात सहयोग से शिक्षा मिशन में जुड़ें', href: '#kafalat' }
        ]
      },
      ne: {
        badge: 'ताजा सूचना',
        pauseText: 'रोक्नुहोस्',
        playText: 'सुरु गर्नुहोस्',
        pauseLabel: 'चलिरहेका सूचना रोक्नुहोस्',
        playLabel: 'चलिरहेका सूचना सुरु गर्नुहोस्',
        items: [
          { icon: 'fa-graduation-cap', text: 'शैक्षिक सत्र २०२६-२७ का लागि अनलाइन भर्ना खुला छ', href: '#admissions' },
          { icon: 'fa-bed', text: 'विद्यार्थीहरूका लागि निःशुल्क छात्रावास तथा भोजन सुविधा', href: '#about' },
          { icon: 'fa-book-quran', text: 'हिफ्जुल कुरआन, नाजिरा, दीनीयात र आधुनिक विद्यालय शिक्षा', href: '#programs' },
          { icon: 'fa-id-card', text: 'आधिकारिक CR80 PVC विद्यार्थी र शिक्षक परिचय पत्र स्टुडियो', href: 'student-id-card.html' },
          { icon: 'fa-hand-holding-heart', text: 'विद्यार्थी संरक्षण र सहयोग अभियानमा सहभागी बन्नुहोस्', href: '#kafalat' }
        ]
      },
      en: {
        badge: 'Latest Notice',
        pauseText: 'Pause',
        playText: 'Play',
        pauseLabel: 'Pause scrolling announcements',
        playLabel: 'Play scrolling announcements',
        items: [
          { icon: 'fa-graduation-cap', text: 'Admissions Open for Academic Session 2026-27 — Apply Online Now', href: '#admissions' },
          { icon: 'fa-bed', text: '100% Free Residential Boarding, Meals & Books for Deserving Students', href: '#about' },
          { icon: 'fa-book-quran', text: 'Hifz-ul-Quran, Nazira, Darul Ifta & Modern School Academics', href: '#programs' },
          { icon: 'fa-id-card', text: 'Official CR80 PVC Student & Faculty ID Card Studio Ready', href: 'student-id-card.html' },
          { icon: 'fa-hand-holding-heart', text: 'Sponsor a Student or Support Madrasa Zakat & Sadqat Initiatives', href: '#kafalat' }
        ]
      }
    };

    function escapeHtml(str) {
      return String(str || '').replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[ch]));
    }

    function renderTicker() {
      const lang = (document.documentElement.getAttribute('lang') || window.currentLang || 'ur').toLowerCase();
      const copy = localeCopy[lang] || localeCopy.ur;
      if (badgeLabel) badgeLabel.textContent = copy.badge;

      const dynamicItems = [];
      const noticesTr = window.appTranslations && window.appTranslations.noticesData;
      const locFn = typeof window.localizeDynamicField === 'function' ? window.localizeDynamicField : (v => v || '');
      const findNoticeTrans = (notice) => {
        if (!noticesTr) return null;
        if (notice.id && noticesTr[notice.id] && noticesTr[notice.id][lang]) return noticesTr[notice.id][lang];
        const rawT = String(notice.title || notice.titleUrdu || '').replace(/\s+/g, ' ').trim();
        for (const k of Object.keys(noticesTr)) {
          const entry = noticesTr[k];
          if (entry && entry.ur && String(entry.ur.title || '').replace(/\s+/g, ' ').trim() === rawT) {
            return entry[lang] || null;
          }
        }
        return null;
      };
      if (Array.isArray(window.noticesDB) && window.noticesDB.length) {
        window.noticesDB.slice(0, 5).forEach((notice) => {
          const nTr = findNoticeTrans(notice);
          let nTitle = nTr ? nTr.title : '';
          if (!nTitle) {
            if (lang === 'en') nTitle = notice.titleEn || locFn(notice.title || notice.titleUrdu, notice.titleEn || '') || notice.title || notice.titleUrdu;
            else if (lang === 'hi') nTitle = notice.titleHi || locFn(notice.title || notice.titleUrdu, notice.titleEn || '') || notice.titleEn || notice.title;
            else if (lang === 'ne') nTitle = notice.titleNe || locFn(notice.title || notice.titleUrdu, notice.titleEn || '') || notice.titleEn || notice.title;
            else nTitle = notice.title || notice.titleUrdu || notice.titleEn;
          }
          if (nTitle) {
            dynamicItems.push({
              icon: 'fa-bell',
              text: nTitle,
              href: 'javascript:void(0)',
              noticeId: notice.id ? String(notice.id) : ''
            });
          }
        });
      }
      if (Array.isArray(window.newsDB) && window.newsDB.length) {
        const tr = window.appTranslations && window.appTranslations.newsData;
        window.newsDB.slice(0, 3).forEach((n) => {
          const localized = tr && tr[n.id] && tr[n.id][lang];
          const text = localized
            ? localized.title
            : (lang === 'ur' ? (n.titleUrdu || n.title || n.titleEn) : (n[`title${lang.charAt(0).toUpperCase() + lang.slice(1)}`] || (lang === 'en' ? n.titleEn : '') || locFn(n.titleUrdu || n.title, n.titleEn || '') || n.titleEn || n.titleUrdu));
          if (text) dynamicItems.push({ icon: 'fa-bullhorn', text, href: '#news' });
        });
      }

      const items = [...dynamicItems, ...copy.items];
      const groupHtml = items.map((item) => {
        const clickAttr = item.noticeId
          ? ` onclick="if (typeof openNoticeDetailsModal === 'function') { openNoticeDetailsModal('${escapeHtml(item.noticeId)}'); } else if (typeof openNoticeBoardModal === 'function') { openNoticeBoardModal(); } return false;"`
          : (item.href === 'javascript:void(0)' ? ` onclick="if (typeof openNoticeBoardModal === 'function') openNoticeBoardModal(); return false;"` : '');
        return (
          `<a href="${escapeHtml(item.href)}"${clickAttr} class="mib-ticker-item">` +
            `<i class="fa-solid ${escapeHtml(item.icon)} text-[#DFB963] text-xs"></i>` +
            `<span>${escapeHtml(item.text)}</span>` +
          `</a><span class="mib-ticker-sep" aria-hidden="true">◆</span>`
        );
      }).join('');

      track.innerHTML = `
        <div class="mib-ticker-group">${groupHtml}</div>
        <div class="mib-ticker-group" aria-hidden="true">${groupHtml}</div>
      `;

      syncToggleButton();
    }

    function syncToggleButton() {
      if (!toggleBtn) return;
      const lang = (document.documentElement.getAttribute('lang') || 'ur').toLowerCase();
      const copy = localeCopy[lang] || localeCopy.ur;
      const paused = bar.classList.contains('is-paused');
      toggleBtn.setAttribute('aria-label', paused ? copy.playLabel : copy.pauseLabel);
      toggleBtn.innerHTML = paused
        ? `<i class="fa-solid fa-play text-[10px]"></i><span>${copy.playText}</span>`
        : `<i class="fa-solid fa-pause text-[10px]"></i><span>${copy.pauseText}</span>`;
    }

    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        bar.classList.toggle('is-paused');
        syncToggleButton();
      });
    }

    window.renderAnnouncementTicker = renderTicker;
    renderTicker();

    const langObserver = new MutationObserver(() => renderTicker());
    langObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'dir'] });
  }

  function initAll() {
    syncMotionRootClass();
    annotatePageElements();
    initScrollReveals();
    initGoldenParticles();
    initHeroMouseParallax();
    initParallaxLayers();
    initNavigationAndProgress();
    initHeroCampusFade();
    initStatCounters();
    initAnnouncementTicker();
  }

  if (typeof prefersReducedMotionQuery.addEventListener === 'function') {
    prefersReducedMotionQuery.addEventListener('change', syncMotionRootClass);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }
})();
