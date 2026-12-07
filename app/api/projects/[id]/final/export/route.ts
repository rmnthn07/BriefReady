import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedBuilder } from '@/lib/auth/session';
import { getActiveFinalBrief, getOwnedProject, type FinalBriefRow } from '@/lib/db';

export const runtime = 'nodejs';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function renderBriefMarkdown(projectName: string, brief: FinalBriefRow): string {
  if (brief.markdown?.trim()) {
    return brief.markdown;
  }

  const lines: string[] = [
    `# ${brief.content?.title || projectName} (v${brief.version})`,
    '',
  ];

  if (brief.content?.summary ?? brief.content?.overview) {
    lines.push((brief.content.summary ?? brief.content.overview)!, '');
  }

  for (const section of brief.content?.sections ?? []) {
    lines.push(`## ${section.heading ?? section.title ?? 'Section'}`, '');
    for (const item of section.items ?? []) {
      const keys = item.requirement_ids?.join(', ') || item.req_key;
      const prefix = keys ? `**${keys}** — ` : '';
      lines.push(`- ${prefix}${item.text}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const builder = await getAuthenticatedBuilder();
    if (!builder) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await context.params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const project = await getOwnedProject(id, builder.id);
    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 });
    }

    const brief = await getActiveFinalBrief(project.id);
    if (!brief || brief.status !== 'final') {
      return NextResponse.json(
        { error: 'Export is only available once both parties approve the brief.' },
        { status: 403 }
      );
    }

    const format = request.nextUrl.searchParams.get('format') ?? 'md';
    const md = renderBriefMarkdown(project.name, brief);
    const slug =
      project.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'brief';

    if (format === 'pdf') {
      const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(project.name)} — v${brief.version}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #141414; max-width: 760px; margin: 40px auto; padding: 0 24px; line-height: 1.6; }
    pre { white-space: pre-wrap; font-family: inherit; }
    @media print { body { margin: 0; } }
  </style>
</head>
<body>
  <pre>${escapeHtml(md)}</pre>
  <script>window.print();</script>
</body>
</html>`;
      return new NextResponse(html, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }

    return new NextResponse(md, {
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="${slug}-v${brief.version}.md"`,
      },
    });
  } catch (err) {
    console.error('GET /api/projects/[id]/final/export error:', err);
    return NextResponse.json(
      { error: 'Unable to export brief.' },
      { status: 500 }
    );
  }
}
