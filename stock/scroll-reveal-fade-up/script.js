// 要素がビューポートに20%入ったら .is-visible を付与（1回だけ）
const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    }
  }
}, { threshold: 0.2 });

document.querySelectorAll('.reveal-item').forEach((el) => observer.observe(el));
