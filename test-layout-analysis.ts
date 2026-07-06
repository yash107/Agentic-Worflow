import 'dotenv/config';
import { chromium, Browser, Page, BrowserContext } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

async function testLayoutAnalysis() {
  const baseUrl = process.env.BASE_URL || 'https://medjourne.com';
  const pagesToTest = [
    `${baseUrl}/`,
    `${baseUrl}/login`,
    `${baseUrl}/signup`,
  ];

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  });

  const page = await context.newPage();

  const allIssues: any[] = [];

  try {
    for (const url of pagesToTest) {
      console.log(`\n=== Analyzing layout: ${url} ===`);
      
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle', { timeout: 15000 });

      const layoutIssues = await page.evaluate(() => {
        // @ts-ignore - Browser context code
        const allElements = document.querySelectorAll('*');
        const issues: any[] = [];
        
        // Check for content occlusion (sidebar covering content)
        // @ts-ignore
        const mainContent = document.querySelector('main, [role="main"], .main-content, [class*="main"], [class*="content"]');
        // @ts-ignore
        const sidebar = document.querySelector('aside, [role="complementary"], .sidebar, .side-panel, [class*="sidebar"], [class*="side"]');
        
        if (mainContent && sidebar) {
          // @ts-ignore
          const mainRect = mainContent.getBoundingClientRect();
          // @ts-ignore
          const sidebarRect = sidebar.getBoundingClientRect();
          
          // Check if sidebar overlaps main content area
          const overlapsMain = !(sidebarRect.right < mainRect.left || 
                                sidebarRect.left > mainRect.right || 
                                sidebarRect.bottom < mainRect.top || 
                                sidebarRect.top > mainRect.bottom);
          
          if (overlapsMain) {
            // @ts-ignore
            const sidebarZIndex = parseInt(window.getComputedStyle(sidebar).zIndex) || 0;
            // @ts-ignore
            const mainZIndex = parseInt(window.getComputedStyle(mainContent).zIndex) || 0;
            
            if (sidebarZIndex > mainZIndex) {
              issues.push({
                type: 'sidebar_occlusion',
                severity: 'critical',
                description: 'Sidebar is occluding main content area',
                sidebar: {
                  // @ts-ignore
                  element: sidebar.tagName.toLowerCase(),
                  // @ts-ignore
                  id: sidebar.id,
                  // @ts-ignore
                  className: sidebar.className,
                  rect: {
                    top: sidebarRect.top,
                    left: sidebarRect.left,
                    width: sidebarRect.width,
                    height: sidebarRect.height
                  },
                  zIndex: sidebarZIndex
                },
                mainContent: {
                  // @ts-ignore
                  element: mainContent.tagName.toLowerCase(),
                  // @ts-ignore
                  id: mainContent.id,
                  // @ts-ignore
                  className: mainContent.className,
                  rect: {
                    top: mainRect.top,
                    left: mainRect.left,
                    width: mainRect.width,
                    height: mainRect.height
                  },
                  zIndex: mainZIndex
                }
              });
            }
          }
        }
        
        // Check for overflow issues
        // @ts-ignore
        const overflowElements = Array.from(allElements).filter((el: any) => {
          // @ts-ignore
          const style = window.getComputedStyle(el);
          // @ts-ignore
          const rect = el.getBoundingClientRect();
          // @ts-ignore
          const scrollHeight = el.scrollHeight;
          // @ts-ignore
          const clientHeight = el.clientHeight;
          
          return (style.overflow === 'auto' || style.overflow === 'scroll' || style.overflowX === 'auto' || style.overflowX === 'scroll' || style.overflowY === 'auto' || style.overflowY === 'scroll') &&
                 scrollHeight > clientHeight &&
                 rect.height < 100;
        });
        
        overflowElements.forEach((el: any) => {
          // @ts-ignore
          const style = window.getComputedStyle(el);
          // @ts-ignore
          const rect = el.getBoundingClientRect();
          issues.push({
            type: 'overflow_issue',
            severity: 'warning',
            description: 'Small container with overflow detected',
            element: el.tagName.toLowerCase(),
            id: el.id,
            className: el.className,
            dimensions: {
              height: rect.height,
              // @ts-ignore
              scrollHeight: el.scrollHeight,
              // @ts-ignore
              clientHeight: el.clientHeight,
              overflow: style.overflow
            }
          });
        });
        
        // Check for elements outside viewport
        // @ts-ignore
        const outOfViewport = Array.from(allElements).filter((el: any) => {
          // @ts-ignore
          const rect = el.getBoundingClientRect();
          // @ts-ignore
          const style = window.getComputedStyle(el);
          return rect.right < 0 || 
                 // @ts-ignore
                 rect.left > window.innerWidth ||
                 rect.bottom < 0 ||
                 // @ts-ignore
                 rect.top > window.innerHeight;
        }).filter((el: any) => {
          // @ts-ignore
          const style = window.getComputedStyle(el);
          return style.position !== 'fixed' && style.position !== 'absolute';
        });
        
        if (outOfViewport.length > 5) {
          issues.push({
            type: 'elements_out_of_viewport',
            severity: 'info',
            description: `${outOfViewport.length} elements positioned outside viewport`,
            count: outOfViewport.length
          });
        }
        
        return {
          issues,
          // @ts-ignore
          totalElements: allElements.length
        };
      });

      console.log(`Found ${layoutIssues.issues.length} layout issues`);
      console.log(`Total elements: ${layoutIssues.totalElements}`);

      layoutIssues.issues.forEach((issue: any) => {
        console.log(`  [${issue.severity.toUpperCase()}] ${issue.type}: ${issue.description}`);
        allIssues.push({
          url,
          ...issue
        });
      });
    }

    // Save report
    const reportPath = './layout-analysis-report.json';
    fs.writeFileSync(reportPath, JSON.stringify(allIssues, null, 2));
    console.log(`\n✅ Layout analysis complete. Report saved to: ${reportPath}`);

    // Summary
    console.log('\n=== SUMMARY ===');
    const criticalIssues = allIssues.filter(i => i.severity === 'critical');
    const warningIssues = allIssues.filter(i => i.severity === 'warning');
    const infoIssues = allIssues.filter(i => i.severity === 'info');

    console.log(`Critical issues: ${criticalIssues.length}`);
    console.log(`Warning issues: ${warningIssues.length}`);
    console.log(`Info issues: ${infoIssues.length}`);

    if (criticalIssues.length > 0) {
      console.log('\n🚨 CRITICAL ISSUES:');
      criticalIssues.forEach(issue => {
        console.log(`  - ${issue.description}`);
        console.log(`    URL: ${issue.url}`);
      });
    }

  } finally {
    await context.close();
    await browser.close();
  }
}

testLayoutAnalysis().catch((error) => {
  console.error('Test failed:', error);
  process.exit(1);
});
