const { src, dest, series, parallel, watch } = require('gulp');
const sass = require('gulp-sass')(require('sass'));
const fileInclude = require('gulp-file-include');
const browserSync = require('browser-sync').create();
const del = require('del');
const sourcemaps = require('gulp-sourcemaps');
const through2 = require('through2');
const Vinyl = require('vinyl');
const path = require('path');
const fs = require('fs');
const htmlBeautify = require('gulp-html-beautify');
const cssbeautify = require('gulp-cssbeautify');

// Helpers
function titleCase(str) {
    return String(str)
        .replace(/^_/, '')
        .replace(/\.[^.]+$/, '')
        .replace(/[-_]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\b\w/g, m => m.toUpperCase());
}

function cleanFileName(basename) {
    return basename.replace(/^_/, '');
}

function getTopFolderUnderPages(pageFile) {
    const relFromPages = path.relative(pageFile.base, pageFile.path);
    const parts = path.dirname(relFromPages).split(path.sep).filter(Boolean);
    return parts.length ? parts[0] : null;
}

// Paths
const paths = {
    html: {
        pages: 'src/html/pages/**/*.html',
        dest: 'dist/',
        watch: 'src/html/**/*.html'
    },
    scss: {
        src: 'src/assets/scss/style.scss',
        dest: 'dist/assets/css/',
        watch: 'src/assets/scss/**/*.scss'
    },
    js: {
        src: 'src/assets/js/**/*.js',
        dest: 'dist/assets/js/'
    },
    assets: {
        src: ['src/assets/**', '!src/assets/scss{,/**}'],
        dest: 'dist/assets/'
    }
};

// Clean dist
function clean() {
    return del(['dist']);
}

// HTML build
function html() {
    const masterPath = 'src/html/layouts/_master.html';
    const masterTemplate = fs.readFileSync(masterPath, 'utf8');

    return src(paths.html.pages)
        .pipe(
            through2.obj(function (pageFile, _, cb) {
                if (!pageFile.isBuffer()) return cb(null, pageFile);

                const basename = path.basename(pageFile.path);
                const startsWithUnderscore = basename.startsWith('_');
                const outBase = cleanFileName(basename);
                const title = titleCase(basename);

                let finalContent;

                if (startsWithUnderscore) {
                    const pageRelPathFromHtml = path.relative(path.join(pageFile.base, '..'), pageFile.path).replace(/\\/g, '/');
                    const sectionForInclude = `html/${pageRelPathFromHtml}`;
                    const topFolder = getTopFolderUnderPages(pageFile);
                    let chosenLayout = 'html/layouts/_layout.html';
                    if (topFolder) {
                        const candidateFs = path.join(pageFile.base, '..', 'layouts', `_${topFolder}.html`);
                        if (fs.existsSync(candidateFs)) chosenLayout = `html/layouts/_${topFolder}.html`;
                    }
                    const contentPath = chosenLayout;

                    finalContent = masterTemplate
                        .replace(
                            "@@include('@@content', {\"title\":\"@@title\",\"section\":\"@@section\"})",
                            `@@include('${contentPath}', {"title":"${title}","section":"${sectionForInclude}"})`
                        )
                        .replace(/@@title/g, title);
                } else {
                    const pageContent = pageFile.contents.toString('utf8');
                    finalContent = masterTemplate
                        .replace(/@@include\s*\(\s*'@@content'.*?\)/s, pageContent)
                        .replace(/@@title/g, title);
                }

                const wrapper = new Vinyl({
                    cwd: pageFile.cwd,
                    base: pageFile.base,
                    path: path.join(pageFile.base, outBase),
                    contents: Buffer.from(finalContent)
                });

                this.push(wrapper);
                cb();
            })
        )
        .pipe(fileInclude({ prefix: '@@', basepath: 'src' }))
        .pipe(htmlBeautify({ indent_size: 2, preserve_newlines: true }))
        .pipe(dest(paths.html.dest))
        .pipe(browserSync.stream());
}

// SCSS → CSS
// function scss() {
//     return src(paths.scss.src)
//         .pipe(sourcemaps.init())
//         .pipe(sass().on('error', sass.logError))
//         .pipe(cssbeautify({ indent: '  ', autosemicolon: true }))
//         .pipe(sourcemaps.write('.'))
//         .pipe(dest(paths.scss.dest))
//         .pipe(browserSync.stream());
// }

// replace your scss() with this:
function scss() {
  return src(paths.scss.src, { sourcemaps: true })
    .pipe(sass.sync({ outputStyle: 'expanded', includePaths: ['src/assets/scss'] }).on('error', sass.logError))
    .pipe(dest(paths.scss.dest, { sourcemaps: '.' }))
    .pipe(cssbeautify({ indent: '  ', autosemicolon: true }))
    .pipe(browserSync.stream());
}





// Copy assets (images, fonts, js, etc.)
function assets() {
    return src(paths.assets.src, { encoding: false })
        .pipe(dest(paths.assets.dest))
        .pipe(browserSync.stream());
}

// Serve + watch
function serve() {
    browserSync.init({
        server: { baseDir: 'dist' }
    });

    watch(paths.html.watch, html);
    watch(paths.scss.watch, scss);
    watch(paths.js.src, series(assets, function reloadJs(cb) {
        browserSync.reload();
        cb();
    }));

    // ✅ Watch all assets (like images, fonts, etc.)
    watch(paths.assets.src, series(assets));
}

// Default task
exports.default = series(
    clean,
    parallel(html, scss, assets),
    serve
);
