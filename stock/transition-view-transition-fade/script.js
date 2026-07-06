// 2.4秒ごとに View Transitions API でパネルを切り替える（非対応ブラウザは即時切替）
const panel = document.querySelector('.vt-panel');
const states = ['DESIGN', 'DEVELOP'];
let index = 0;

setInterval(() => {
  index = (index + 1) % states.length;
  const apply = () => {
    panel.textContent = states[index];
    panel.classList.toggle('is-b', index === 1);
  };
  if (document.startViewTransition) {
    document.startViewTransition(apply);
  } else {
    apply();
  }
}, 2400);
