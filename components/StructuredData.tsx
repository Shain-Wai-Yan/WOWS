import React from 'react';
import {
  jsonLdGraph,
  organizationJsonLd,
  websiteJsonLd,
  softwareApplicationJsonLd,
} from '@/lib/seo';

/**
 * Sitewide entity graph, emitted once in the root `<head>`.
 *
 * One `<script>` holding a single `@graph`, not several holding disconnected
 * objects. Nodes inside a graph resolve each other's `@id` references — so
 * `WebSite.publisher` → `Organization`, `Organization.founder` → the Person on
 * shainwaiyan.com — whereas separate blocks leave Google to infer the
 * relationships, which it does not reliably do.
 *
 * Page-specific nodes (BlogPosting, FinancialProduct, BreadcrumbList) are
 * emitted by their own routes and reference these by `@id` rather than
 * redefining them.
 */
const StructuredData = () => {
  const graph = jsonLdGraph(
    organizationJsonLd(),
    websiteJsonLd(),
    softwareApplicationJsonLd(),
  );

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
    />
  );
};

export default StructuredData;
