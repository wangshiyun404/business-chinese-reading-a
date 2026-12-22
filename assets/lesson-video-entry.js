/* A small optional video entrance; original course data and teaching state stay authoritative. */
(function(){
 'use strict';

 const textbookVideos = {
  '3/kewen': {title: '入职培训 · 课文视频', file: 'lesson03-reading.mp4?v=87a3e7c5', poster: 'lesson03-reading-cover.jpg'},
  '5/duihua': {title: '会见客户 · 会话视频', file: 'lesson05-dialogue.mp4', poster: 'lesson05-dialogue-cover.jpg'},
  '5/kewen': {title: '会见客户 · 课文视频', file: 'lesson05-reading.mp4', poster: 'lesson05-reading-cover.jpg'},
  '6/duihua': {title: '日程安排 · 会话视频', file: 'lesson06-dialogue.mp4', poster: 'lesson06-dialogue-cover.jpg'},
  '6/kewen': {title: '日程安排 · 课文视频', file: 'lesson06-reading.mp4', poster: 'lesson06-reading-cover.jpg'}
 };
 function mountTextbookVideo() {
  const state = window.BusinessBook.getState();
  const clip = textbookVideos[state.lesson + '/' + state.section];
  if (state.view !== 'lesson' || !clip) return;
  const body = document.getElementById('sec-body');
  const heading = body && body.querySelector('.sec-title');
  if (!heading || body.querySelector('.textbook-video')) return;

  const figure = document.createElement('figure');
  figure.className = 'card textbook-video';
  const caption = document.createElement('figcaption');
  caption.textContent = clip.title;
  const video = document.createElement('video');
  video.controls = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.setAttribute('aria-label', clip.title);
  if (clip.poster) video.poster = 'assets/videos/' + clip.poster;
  video.src = 'assets/videos/' + clip.file;
  figure.append(caption, video);
  heading.after(figure);
 }
 function mount(){
  mountTextbookVideo();
  if(location.protocol!=='file:')return; /* 视频在教师本机，在线版不显示 */
  const row=document.querySelector('.rl-page .rl-actions');
  if(!row||row.querySelector('[data-lesson-video]'))return;
  const link=document.createElement('a');
  link.className='rl-btn primary';link.dataset.lessonVideo='1';
  link.href="about:blank";
  link.target='_blank';link.rel='noopener';
  link.textContent='▶ 观看六章视频 · 日常语气版 · 25:18';
  link.style.textDecoration='none';
  link.title='六章完整三维教学动画，日常口吻AI配音；含章节定位、练习暂停点、字幕字号、播放进度与画笔';
  row.prepend(link);
 }
 document.addEventListener('business-render',mount);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();
