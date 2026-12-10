import React, { useEffect, useRef } from 'react';

const PALETTE = ['#4285F4', '#8B5CF6', '#10B981', '#F59E0B', '#94A3B8'];

export default function AntigravityCanvas() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = motionQuery.matches;
    let animationId = null;
    let isInView = true;
    let width = 0;
    let height = 0;
    const mouse = { x: -9999, y: -9999, active: false };

    const particles = [];

    const getTargetParticleCount = () => (window.innerWidth < 768 ? 20 : 52);

    const createParticle = (randomY = true) => {
      const shapes = ['dot', 'ring', 'diamond', 'pill'];
      return {
        x: Math.random() * (width || window.innerWidth),
        y: randomY ? Math.random() * (height || window.innerHeight) : (height || window.innerHeight) + 20,
        vx: (Math.random() - 0.5) * 0.25,
        vy: -(0.22 + Math.random() * 0.45),
        size: 2.2 + Math.random() * 4.0,
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        alpha: 0.22 + Math.random() * 0.34,
        shape: shapes[Math.floor(Math.random() * shapes.length)],
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.012,
      };
    };

    const syncParticleCount = () => {
      const target = getTargetParticleCount();
      while (particles.length < target) {
        particles.push(createParticle(true));
      }
      if (particles.length > target) {
        particles.length = target;
      }
    };

    const resize = () => {
      const parent = canvas.parentElement;
      width = parent ? parent.clientWidth : window.innerWidth;
      height = parent ? parent.clientHeight : window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      syncParticleCount();
    };

    resize();

    const handleMouseMove = (e) => {
      if (!isInView || prefersReducedMotion) return;
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
      mouse.active = true;
    };

    const handleMouseLeave = () => {
      mouse.active = false;
      mouse.x = -9999;
      mouse.y = -9999;
    };

    const drawParticle = (p) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = p.alpha;

      if (p.shape === 'dot') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, p.size + 1.2, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'diamond') {
        ctx.fillStyle = p.color;
        const s = p.size * 1.35;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        const w = p.size * 2.2;
        const h = p.size * 0.9;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(-w / 2, -h / 2, w, h, h / 2);
        } else {
          ctx.rect(-w / 2, -h / 2, w, h);
        }
        ctx.fill();
      }

      ctx.restore();
    };

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (!prefersReducedMotion) {
          if (mouse.active) {
            const dx = p.x - mouse.x;
            const dy = p.y - mouse.y;
            const distSq = dx * dx + dy * dy;
            const radius = 135;
            if (distSq < radius * radius && distSq > 0.01) {
              const dist = Math.sqrt(distSq);
              const force = ((radius - dist) / radius) * 0.65;
              p.vx += (dx / dist) * force;
              p.vy += (dy / dist) * force;
            }
          }

          p.vx *= 0.96;
          p.vy = p.vy * 0.96 + (-(0.25 + (i % 5) * 0.06)) * 0.04;
          p.x += p.vx;
          p.y += p.vy;
          p.rotation += p.rotSpeed;

          if (p.y < -24) {
            p.y = height + 20;
            p.x = Math.random() * width;
          }
          if (p.x < -24) p.x = width + 20;
          if (p.x > width + 24) p.x = -20;
        }

        drawParticle(p);
      }

      if (!prefersReducedMotion && isInView) {
        animationId = requestAnimationFrame(renderFrame);
      } else {
        animationId = null;
      }
    };

    const startLoop = () => {
      if (!animationId && !prefersReducedMotion && isInView) {
        animationId = requestAnimationFrame(renderFrame);
      }
    };

    const stopLoop = () => {
      if (animationId) {
        cancelAnimationFrame(animationId);
        animationId = null;
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isInView = entry.isIntersecting;
        if (isInView) {
          startLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);

    const handleMotionChange = (e) => {
      prefersReducedMotion = e.matches;
      if (prefersReducedMotion) {
        stopLoop();
        renderFrame();
      } else {
        startLoop();
      }
    };
    motionQuery.addEventListener?.('change', handleMotionChange);

    renderFrame();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      stopLoop();
      observer.disconnect();
      motionQuery.removeEventListener?.('change', handleMotionChange);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
