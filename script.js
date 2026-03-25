/* ============================================
   OTAKU THREADS - Main JavaScript
   ============================================ */

// --- Particle Background ---
(function initParticles() {
  const canvas = document.getElementById('particleCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let particles = [];
  const PARTICLE_COUNT = 60;

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  class Particle {
    constructor() { this.reset(); }
    reset() {
      this.x = Math.random() * canvas.width;
      this.y = Math.random() * canvas.height;
      this.size = Math.random() * 2 + 0.5;
      this.speedX = (Math.random() - 0.5) * 0.3;
      this.speedY = (Math.random() - 0.5) * 0.3;
      this.opacity = Math.random() * 0.3 + 0.05;
    }
    update() {
      this.x += this.speedX;
      this.y += this.speedY;
      if (this.x < 0 || this.x > canvas.width || this.y < 0 || this.y > canvas.height) this.reset();
    }
    draw() {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(233, 69, 96, ${this.opacity})`;
      ctx.fill();
    }
  }

  for (let i = 0; i < PARTICLE_COUNT; i++) particles.push(new Particle());

  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => { p.update(); p.draw(); });

    // Draw connections
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 120) {
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(233, 69, 96, ${0.03 * (1 - dist / 120)})`;
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
      }
    }
    requestAnimationFrame(animate);
  }
  animate();
})();

// --- Cursor Glow ---
(function initCursorGlow() {
  const glow = document.getElementById('cursorGlow');
  if (!glow) return;
  let mouseX = 0, mouseY = 0;
  document.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    glow.style.opacity = '1';
    glow.style.left = mouseX + 'px';
    glow.style.top = mouseY + 'px';
  });
  document.addEventListener('mouseleave', () => { glow.style.opacity = '0'; });
})();

// --- Navbar Scroll Effect ---
(function initNavbar() {
  const navbar = document.getElementById('navbar');
  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 50);
  });
})();

// --- Mobile Menu Toggle ---
(function initMobileMenu() {
  const toggle = document.getElementById('menuToggle');
  const links = document.getElementById('navLinks');
  if (!toggle || !links) return;
  toggle.addEventListener('click', () => {
    links.classList.toggle('active');
  });
  links.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => links.classList.remove('active'));
  });
})();

// --- Scroll Reveal ---
(function initReveal() {
  const reveals = document.querySelectorAll('.line-reveal');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        setTimeout(() => entry.target.classList.add('revealed'), i * 100);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });
  reveals.forEach(el => observer.observe(el));
  // Trigger hero reveals on load
  setTimeout(() => reveals.forEach((el, i) => {
    if (el.closest('.hero')) setTimeout(() => el.classList.add('revealed'), i * 150);
  }), 300);
})();

// --- Counter Animation ---
(function initCounters() {
  const counters = document.querySelectorAll('.stat-number');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const el = entry.target;
        const target = parseInt(el.getAttribute('data-target'));
        if (!target) return;
        const duration = 2000;
        const step = target / (duration / 16);
        let current = 0;
        const timer = setInterval(() => {
          current += step;
          if (current >= target) { current = target; clearInterval(timer); }
          el.textContent = Math.floor(current).toLocaleString();
        }, 16);
        observer.unobserve(el);
      }
    });
  }, { threshold: 0.5 });
  counters.forEach(c => observer.observe(c));
})();

// --- Countdown Timer ---
(function initCountdown() {
  // Set drop date to 7 days from now
  const dropDate = new Date();
  dropDate.setDate(dropDate.getDate() + 7);
  dropDate.setHours(18, 0, 0, 0);

  function update() {
    const now = new Date();
    const diff = dropDate - now;
    if (diff <= 0) return;

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const secs = Math.floor((diff % (1000 * 60)) / 1000);

    const d = document.getElementById('days');
    const h = document.getElementById('hours');
    const m = document.getElementById('minutes');
    const s = document.getElementById('seconds');
    if (d) d.textContent = String(days).padStart(2, '0');
    if (h) h.textContent = String(hours).padStart(2, '0');
    if (m) m.textContent = String(mins).padStart(2, '0');
    if (s) s.textContent = String(secs).padStart(2, '0');
  }
  update();
  setInterval(update, 1000);
})();

// --- Collection Products ---
(function initCollection() {
  const products = [
    { name: 'Demon Slayer Flame', category: 'shonen', price: 44.99, kanji: '炎', color: '#e94560' },
    { name: 'Mecha Genesis', category: 'mecha', price: 49.99, kanji: '機', color: '#06b6d4' },
    { name: 'Shadow Ninja', category: 'shonen', price: 39.99, kanji: '忍', color: '#7c3aed' },
    { name: 'Neon Samurai', category: 'cyberpunk', price: 54.99, kanji: '侍', color: '#f59e0b' },
    { name: 'Spirit Fox', category: 'fantasy', price: 47.99, kanji: '狐', color: '#e94560' },
    { name: 'Titan Breaker', category: 'shonen', price: 42.99, kanji: '巨', color: '#22c55e' },
    { name: 'Ghost Protocol', category: 'cyberpunk', price: 52.99, kanji: '幽', color: '#7c3aed' },
    { name: 'Iron Warrior', category: 'mecha', price: 49.99, kanji: '鉄', color: '#06b6d4' },
    { name: 'Dark Sorcerer', category: 'fantasy', price: 46.99, kanji: '闇', color: '#e94560' },
    { name: 'Blood Moon', category: 'seinen', price: 56.99, kanji: '血', color: '#e94560' },
    { name: 'Void Walker', category: 'seinen', price: 51.99, kanji: '虚', color: '#7c3aed' },
    { name: 'Storm Bringer', category: 'fantasy', price: 48.99, kanji: '嵐', color: '#06b6d4' },
  ];

  const grid = document.getElementById('collectionGrid');
  if (!grid) return;

  function render(filter) {
    const filtered = filter === 'all' ? products : products.filter(p => p.category === filter);
    grid.innerHTML = '';
    filtered.forEach(p => {
      const item = document.createElement('div');
      item.className = 'collection-item';
      item.innerHTML = `
        <div class="item-image" style="background: linear-gradient(135deg, ${p.color}10, ${p.color}05);">
          <span style="color:${p.color}; filter: drop-shadow(0 0 15px ${p.color}40);">${p.kanji}</span>
        </div>
        <div class="item-info">
          <div class="item-name">${p.name}</div>
          <div class="item-category">${p.category}</div>
          <div class="item-price">$${p.price.toFixed(2)}</div>
        </div>
      `;
      grid.appendChild(item);
    });
  }

  render('all');

  // Filter buttons
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      render(btn.dataset.filter);
    });
  });
})();

// --- Cart ---
let cartCount = 0;
function addToCart(btn) {
  cartCount++;
  const countEl = document.querySelector('.cart-count');
  if (countEl) countEl.textContent = cartCount;

  // Button animation
  const originalText = btn.querySelector('.btn-text').textContent;
  btn.querySelector('.btn-text').textContent = 'ADDED!';
  btn.style.background = 'linear-gradient(135deg, #22c55e, #16a34a)';
  setTimeout(() => {
    btn.querySelector('.btn-text').textContent = originalText;
    btn.style.background = '';
  }, 1500);

  // Toast
  showToast('Added to cart!');
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toastMsg');
  if (!toast) return;
  toastMsg.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
}

// --- Subscribe Form ---
(function initSubscribe() {
  const form = document.getElementById('subscribeForm');
  if (!form) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = form.querySelector('input');
    if (input && input.value) {
      showToast('Welcome to the Otaku fam! 🔥');
      input.value = '';
    }
  });
})();

// --- Smooth Scroll for Nav ---
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', function (e) {
    e.preventDefault();
    const target = document.querySelector(this.getAttribute('href'));
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
});

// --- Tilt effect on drop cards ---
(function initTilt() {
  document.querySelectorAll('[data-tilt]').forEach(card => {
    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const rotateX = (y - centerY) / 20;
      const rotateY = (centerX - x) / 20;
      card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-8px)`;
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });
})();
