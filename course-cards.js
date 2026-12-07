/*!
 * Overachiever Central — course cards
 * Renders course cards from courses.json into any element with [data-courses].
 *
 * Container (GHL Custom Code element):
 *   <div class="course-grid" data-courses="featured" aria-live="polite">
 *     <noscript><a href="/courses">See all courses</a></noscript>
 *   </div>
 *
 * Attributes:
 *   data-courses="featured" | "all"   which courses to show (required)
 *   data-eager="3"                    first N images load eagerly (default 0 = all lazy)
 *   data-schema="true"                add Course list JSON-LD (Courses page only)
 *   data-src="…/courses.json"         override the data URL (e.g. local preview)
 *   data-fallback-href="/courses"     link shown if the data can't load
 *
 * GHL injects tracking code after the page has loaded, so this runs immediately
 * when the document is already parsed instead of waiting for DOMContentLoaded.
 */
(() => {
  const DEFAULT_SRC = 'https://cdn.jsdelivr.net/gh/cadenage/oc-site-assets@main/courses.json';

  const TEMPLATE = `
    <article class="course-card">
      <img class="course-card__image" data-field="image" src="" alt="" width="1280" height="720" decoding="async">
      <div class="course-card__body">
        <span class="course-card__pill" data-field="tag"></span>
        <h3 class="course-card__title" data-field="title"></h3>
        <p class="course-card__text" data-field="description"></p>
        <ul class="course-card__meta">
          <li><i class="fa-regular fa-clock" aria-hidden="true"></i> <span data-field="duration"></span></li>
          <li><i class="fa-regular fa-circle-play" aria-hidden="true"></i> <span data-field="lessons"></span></li>
        </ul>
        <div class="course-card__footer">
          <p class="course-card__price">
            <span class="price-value" data-field="price"></span>
            <s class="price-compare" data-field="compareAt"><span class="sr-only">Regular price </span><span data-field="compareAtValue"></span></s>
          </p>
          <a class="course-card__cta primary-button" data-field="url" href="">View course</a>
        </div>
      </div>
    </article>`;

  const requests = {}; // one fetch per data URL, shared by every grid on the page

  const load = (src) => {
    if (!requests[src]) {
      requests[src] = fetch(src, { cache: 'no-cache' }).then((res) => {
        if (!res.ok) throw new Error(`courses.json ${res.status}`);
        return res.json();
      });
    }
    return requests[src];
  };

  const money = (value, currency) => (value == null ? '' : new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value));

  const absolute = (url, siteUrl) => (url && url.startsWith('/') ? siteUrl + url : url);

  const buildCard = (course, index, eagerCount, currency) => {
    const wrap = document.createElement('div');
    wrap.innerHTML = TEMPLATE.trim();
    const card = wrap.firstElementChild;
    const values = {
      ...course,
      price: money(course.price, currency),
      compareAt: course.compareAt != null && course.compareAt > course.price ? true : null,
      compareAtValue: money(course.compareAt, currency),
    };

    card.querySelectorAll('[data-field]').forEach((el) => {
      const key = el.dataset.field;
      const value = values[key];
      el.removeAttribute('data-field');

      if (value == null || value === '' || value === false) {
        el.remove(); // no image, no compare-at, etc. → leave it out entirely
        return;
      }
      if (key === 'image') {
        el.src = value;
        el.alt = course.imageAlt || '';
        el.setAttribute('loading', index < eagerCount ? 'eager' : 'lazy');
        if (index === 0 && eagerCount > 0) el.setAttribute('fetchpriority', 'high');
      } else if (key === 'url') {
        el.href = value;
        el.setAttribute('aria-label', `View course: ${course.title}`);
      } else if (key !== 'compareAt') {
        el.textContent = value; // textContent, never innerHTML: data can't inject markup
      }
    });
    return card;
  };

  const addSchema = (data) => {
    if (document.getElementById('oc-course-list-schema')) return;
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      itemListElement: data.courses.map((c, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': 'Course',
          name: c.title,
          description: c.description,
          url: absolute(c.url, data.siteUrl),
          ...(c.image ? { image: absolute(c.image, data.siteUrl) } : {}),
          provider: { '@type': 'Organization', name: data.provider.name, sameAs: data.provider.url },
          offers: { '@type': 'Offer', category: 'Paid', price: c.price, priceCurrency: data.currency },
          hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'Online', ...(c.workload ? { courseWorkload: c.workload } : {}) },
        },
      })),
    };
    const tag = document.createElement('script');
    tag.type = 'application/ld+json';
    tag.id = 'oc-course-list-schema';
    tag.textContent = JSON.stringify(schema);
    document.head.appendChild(tag);
  };

  const fallback = (grid) => {
    const p = document.createElement('p');
    p.className = 'course-grid__fallback';
    const a = document.createElement('a');
    a.href = grid.dataset.fallbackHref || '/courses';
    a.textContent = 'See all courses';
    p.appendChild(a);
    grid.replaceChildren(p);
  };

  const render = async (grid) => {
    if (grid.dataset.rendered) return;
    grid.dataset.rendered = 'pending';
    grid.setAttribute('aria-busy', 'true');
    try {
      const data = await load(grid.dataset.src || DEFAULT_SRC);
      const list = grid.dataset.courses === 'featured' ? data.courses.filter((c) => c.featured) : data.courses;
      const eager = parseInt(grid.dataset.eager, 10) || 0;
      const fragment = document.createDocumentFragment();
      list.forEach((course, i) => fragment.appendChild(buildCard(course, i, eager, data.currency || 'USD')));
      grid.replaceChildren(fragment);
      if (grid.dataset.schema === 'true') addSchema(data);
      grid.dataset.rendered = 'true';
      grid.classList.add('is-loaded');
    } catch (err) {
      console.error('[course-cards]', err);
      fallback(grid);
      grid.dataset.rendered = 'error';
    } finally {
      grid.removeAttribute('aria-busy');
    }
  };

  const init = () => document.querySelectorAll('[data-courses]').forEach(render);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
