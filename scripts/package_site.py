"""Package only public static website assets and the Pages workflow."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from update_database_metadata import main as update_database_metadata
from update_notices import main as update_notices
from audit_public_assets import main as audit_public_assets, audit_archive

root=Path(__file__).resolve().parents[1]
update_notices()
update_database_metadata()
audit_public_assets()
target=root/'output/github-pages-ready.zip'
target.parent.mkdir(parents=True,exist_ok=True)
with ZipFile(target,'w',ZIP_DEFLATED) as archive:
    for file in sorted((root/'web').rglob('*')):
        if file.is_file():
            archive.write(file,file.relative_to(root))
    file=root/'.github/workflows/pages.yml'
    archive.write(file,file.relative_to(root))
    file=root/'.github/workflows/keepalive.yml'
    archive.write(file,file.relative_to(root))
    file=root/'docs/SOURCE_MONITORING.md'
    archive.write(file,file.relative_to(root))
    # The Pages workflow invokes these during both deployment and scheduled runs.
    for name in ('update_database_metadata.py','audit_public_assets.py','prepare_public_site.py','maintenance_plan.py','keep_supabase_alive.py','check_all_sources.py','archived_source_links.json','update_course_catalog.py','update_notices.py','update_academic_calendar.py','update_program_catalog.py','update_department_faculty.py','prepare_department_timetable.py','update_department_timetable.py','program_details.json','check_site_sources.py','site_data_sources.json'):
        file=root/'scripts'/name
        archive.write(file,file.relative_to(root))
    for name in ('scripts/cloudflare/worker.mjs','scripts/cloudflare/wrangler.toml','tests/grade-verify.test.cjs'):
        archive.write(root/name,name)
    for directory in ('supabase',):
        for file in sorted((root/directory).rglob('*')):
            if file.is_file():
                archive.write(file,file.relative_to(root))
    for name in ('scripts/configure_accounts.py','scripts/package_site.py','scripts/read_publish_blob.py','docs/ACCOUNTS.md','docs/DEPLOYMENT.md','docs/DEPARTMENT.md','docs/BRANDING.md','tests/test_department_timetable_refresh.py','tests/general-elective.test.cjs','tests/recommended-general.test.cjs','tests/maintenance.test.cjs','tests/test_alpha_security.py','tests/test_daily_maintenance.py','tests/polling.test.cjs','tests/helpers/mock-supabase.cjs','tests/notices.test.cjs','tests/test_update_notices.py','docs/NOTICES.md','docs/MULTI_MAJOR_RULES.md','docs/MULTI_MAJOR_REVIEW.md','docs/SCREENSHOT_IMPORT.md','docs/OPERATIONS.md','docs/OPTIMIZATION.md','docs/ALPHA_TEST_REPORT.md','docs/ALPHA_SOURCE_CHECKS.md'):
        file=root/name
        archive.write(file,file.relative_to(root))
    # Publish only self-contained regression tests; research/archive tests stay local.
    for file in sorted((root/'tests').glob('*.test.cjs'))+[root/'tests/test_public_build.py']:
        relative=file.relative_to(root).as_posix()
        if relative not in archive.namelist():archive.write(file,relative)
audit_archive(target)
print(target)
