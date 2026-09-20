import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { transformPostData, PLACEHOLDER_IMAGE, type StrapiPost } from '../lib/blog.ts';

describe('blog post data transformation', () => {
  const strapiOrigin = (
    process.env.NEXT_PUBLIC_STRAPI_API_URL || 'https://api.shainwaiyan.com/api'
  ).replace(/\/api\/?$/, '');

  test('resolves relative Strapi uploads in featuredImage.url to full origin URL', () => {
    const rawPost = {
      id: 1,
      attributes: {
        title: 'Understanding Candlestick Formations',
        slug: 'candlestick-formations',
        featuredImage: {
          url: '/uploads/candlestick_hero.png',
          width: 1200,
          height: 800,
        },
        content: '<p>Content</p>',
      },
    };

    const post = transformPostData(rawPost as unknown as StrapiPost);
    assert.ok(post);
    assert.equal(post.featuredImage, `${strapiOrigin}/uploads/candlestick_hero.png`);
    assert.equal(post.featuredImageWidth, 1200);
    assert.equal(post.featuredImageHeight, 800);
  });

  test('resolves nested attributes.url in featuredImage.data', () => {
    const rawPost = {
      id: 2,
      attributes: {
        title: 'Market Trends 2026',
        slug: 'market-trends-2026',
        featuredImage: {
          data: {
            attributes: {
              url: '/uploads/trends.jpg',
              width: 1920,
              height: 1080,
            },
          },
        },
        content: '<p>Content</p>',
      },
    };

    const post = transformPostData(rawPost as unknown as StrapiPost);
    assert.ok(post);
    assert.equal(post.featuredImage, `${strapiOrigin}/uploads/trends.jpg`);
    assert.equal(post.featuredImageWidth, 1920);
    assert.equal(post.featuredImageHeight, 1080);
  });

  test('preserves absolute external image URLs', () => {
    const externalUrl = 'https://res.cloudinary.com/demo/image/upload/sample.jpg';
    const rawPost = {
      id: 3,
      attributes: {
        title: 'External Image Post',
        slug: 'external-image',
        featuredImage: {
          url: externalUrl,
        },
        content: '<p>Content</p>',
      },
    };

    const post = transformPostData(rawPost as unknown as StrapiPost);
    assert.ok(post);
    assert.equal(post.featuredImage, externalUrl);
  });

  test('falls back to PLACEHOLDER_IMAGE when featuredImage is missing', () => {
    const rawPost = {
      id: 4,
      attributes: {
        title: 'No Image Post',
        slug: 'no-image',
        content: '<p>Content</p>',
      },
    };

    const post = transformPostData(rawPost as unknown as StrapiPost);
    assert.ok(post);
    assert.equal(post.featuredImage, PLACEHOLDER_IMAGE);
    assert.equal(post.featuredImageWidth, undefined);
    assert.equal(post.featuredImageHeight, undefined);
  });

  test('extracts category names from Strapi relations array or object', () => {
    const rawPost = {
      id: 5,
      attributes: {
        title: 'Category Test',
        slug: 'cat-test',
        categories: {
          data: [{ attributes: { name: 'Technical Analysis' } }, { name: 'Crypto' }],
        },
        tags: ['Bitcoin', 'Ethereum'],
        content: '<p>Word '.repeat(450) + '</p>',
      },
    };

    const post = transformPostData(rawPost as unknown as StrapiPost);
    assert.ok(post);
    assert.deepEqual(post.categories, ['Technical Analysis', 'Crypto']);
    assert.deepEqual(post.tags, ['Bitcoin', 'Ethereum']);
    assert.equal(post.readingTime, '3 min read');
  });
});
