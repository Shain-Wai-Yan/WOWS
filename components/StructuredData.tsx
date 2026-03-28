import React from 'react';

const StructuredData = () => {
  const siteUrl = 'https://wows.shainwaiyan.com';
  const mainBrandUrl = 'https://www.shainwaiyan.com';
  
  const organizationData = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    'name': 'Shain Studio',
    'url': mainBrandUrl,
    'logo': `${siteUrl}/assets/images/logo.png`,
    'sameAs': [
      'https://github.com/Shain-Wai-Yan',
      'https://www.linkedin.com/in/shainwaiyan',
    ],
    'founder': {
      '@type': 'Person',
      'name': 'Shain Wai Yan'
    }
  };

  const softwareApplicationData = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    'name': 'WOWS Stock Analyzer',
    'operatingSystem': 'Web',
    'applicationCategory': 'FinanceApplication',
    'url': siteUrl,
    'description': 'A professional-grade market terminal for stocks, crypto, and global assets with advanced TradingView charts.',
    'author': {
      '@type': 'Person',
      'name': 'Shain Wai Yan'
    },
    'publisher': organizationData,
    'featureList': [
        'Real-time Stock Tracking',
        'Advanced TradingView Charts',
        'Crypto Market Dashboard',
        'AI-Powered Market Analysis',
        'Global Financial Data'
    ]
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationData) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApplicationData) }}
      />
    </>
  );
};

export default StructuredData;
