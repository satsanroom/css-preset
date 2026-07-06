// クリックで開閉をトグルし、aria-expanded も同期する
const menuBtn = document.querySelector('.menu-btn');

menuBtn.addEventListener('click', () => {
  const isOpen = menuBtn.classList.toggle('is-open');
  menuBtn.setAttribute('aria-expanded', String(isOpen));
  menuBtn.setAttribute('aria-label', isOpen ? 'メニューを閉じる' : 'メニューを開く');
});
