test_that("bindings error works", {
  flourish_correct_bindings <- flourish("scatter") |>
    bind_scatter_data(gapminder, x = "lifeExp", y = "gdpPercap")
  expect_no_error(flourish_correct_bindings)
})

test_that("settings error works", {
  flourish_correct_settings <- flourish("scatter") |>
    bind_scatter_data(gapminder, x = "lifeExp", y = "gdpPercap") |>
    set_scatter_details(default_color = "#000000")
  expect_no_error(flourish_correct_settings)
})

test_that("explicit width and height apply to widget and iframe", {
  widget_default <- flourish("scatter")
  iframe_default <- widget_default$prepend[[1]]
  expect_equal(iframe_default$attribs$width, "100%")
  expect_equal(iframe_default$attribs$height, "100%")
  expect_null(iframe_default$attribs$style)
  expect_false(grepl("auto=1", iframe_default$attribs$src))

  widget_na <- flourish("scatter", width = NA, height = "")
  iframe_na <- widget_na$prepend[[1]]
  expect_null(widget_na$width)
  expect_null(widget_na$height)
  expect_equal(iframe_na$attribs$width, "100%")
  expect_equal(iframe_na$attribs$height, "100%")
  expect_false(isTRUE(widget_na$x$fixed_height))

  widget_sized <- flourish("scatter", width = 640, height = 480)
  iframe_sized <- widget_sized$prepend[[1]]
  expect_equal(widget_sized$width, 640)
  expect_equal(widget_sized$height, 480)
  expect_equal(iframe_sized$attribs$width, "640px")
  expect_equal(iframe_sized$attribs$height, "480px")
  expect_equal(iframe_sized$attribs$style, "width: 640px; height: 480px;")
  expect_true(isTRUE(widget_sized$x$fixed_height))

  widget_css_unit <- flourish("scatter", height = "50vh")
  iframe_css_unit <- widget_css_unit$prepend[[1]]
  expect_equal(iframe_css_unit$attribs$height, "50vh")
  expect_equal(iframe_css_unit$attribs$style, "height: 50vh;")
  expect_true(isTRUE(widget_css_unit$x$fixed_height))
})

test_that("knitr HTML output respects fig.height, out.height, out.width, and height_mode", {
  skip_if_not_installed("knitr")

  old_to <- knitr::opts_knit$get("rmarkdown.pandoc.to")
  on.exit(knitr::opts_knit$set(rmarkdown.pandoc.to = old_to), add = TRUE)
  knitr::opts_knit$set(rmarkdown.pandoc.to = "html")

  rmd <- tempfile(fileext = ".Rmd")
  out_md <- tempfile(fileext = ".md")
  on.exit(unlink(c(rmd, out_md)), add = TRUE)

  writeLines(c(
    "```{r fig_chunk, fig.height=10, dpi=72}",
    "w_fig <- flourish('scatter')",
    "cat('FIG:', w_fig$prepend[[1]]$attribs$height, '|', w_fig$prepend[[1]]$attribs$style, '|', w_fig$prepend[[1]]$attribs$src, '\\n')",
    "rendered_tags <- htmltools::renderTags(htmltools::tagList(w_fig))",
    "cat('TAGLIST:', paste(strsplit(rendered_tags$html, '\\n')[[1]], collapse = ' '), '\\n')",
    "```",
    "",
    "```{r out_chunk, out.height='4in', out.width='80%'}",
    "w_out <- flourish('scatter')",
    "cat('OUT:', w_out$prepend[[1]]$attribs$width, '|', w_out$prepend[[1]]$attribs$height, '|', w_out$prepend[[1]]$attribs$style, '\\n')",
    "```",
    "",
    "```{r aspect_chunk}",
    "w_aspect <- flourish('line') |>",
    "  bind_line_bar_pie_data(gapminder, label = 'year', value = 'lifeExp') |>",
    "  set_line_bar_pie_details(height_mode = 'aspect')",
    "cat('ASPECT:', isTRUE(w_aspect$x$auto_height), w_aspect$prepend[[1]]$attribs[['data-auto-height']], w_aspect$prepend[[1]]$attribs$src, '\\n')",
    "w_fixed_mode <- w_aspect |> set_line_bar_pie_details(height_mode = 'fill_space')",
    "cat('FILL:', isTRUE(w_fixed_mode$x$auto_height), is.null(w_fixed_mode$prepend[[1]]$attribs[['data-auto-height']]), w_fixed_mode$prepend[[1]]$attribs$src, '\\n')",
    "w_survey <- flourish('survey') |> set_survey_details(chart_height_mode = 'aspect_ratio')",
    "cat('SURVEY:', isTRUE(w_survey$x$auto_height), w_survey$prepend[[1]]$attribs[['data-auto-height']], w_survey$prepend[[1]]$attribs$src, '\\n')",
    "w_explicit <- flourish('line', height = 500) |> set_line_bar_pie_details(height_mode = 'aspect')",
    "cat('EXPLICIT:', w_explicit$prepend[[1]]$attribs$height, isTRUE(w_explicit$x$auto_height), w_explicit$prepend[[1]]$attribs$src, '\\n')",
    "```"
  ), rmd)

  knitr::knit(rmd, output = out_md, quiet = TRUE)
  lines <- readLines(out_md)

  fig_line <- grep("^## FIG:", lines, value = TRUE)
  expect_match(fig_line, "^## FIG: 720px \\| height: 720px; \\| ")
  expect_false(grepl("auto=1", fig_line))

  taglist_line <- grep("^## TAGLIST:", lines, value = TRUE)
  expect_match(taglist_line, "style=\"height: 720px;\"")
  expect_match(taglist_line, "style=\"width:960px;height:500px;\"")

  out_line <- grep("^## OUT:", lines, value = TRUE)
  expect_match(out_line, "^## OUT: 80% \\| 4in \\| width: 80%; height: 4in;$")

  aspect_line <- grep("^## ASPECT:", lines, value = TRUE)
  expect_match(aspect_line, "^## ASPECT: TRUE true .*&auto=1$")

  fill_line <- grep("^## FILL:", lines, value = TRUE)
  expect_match(fill_line, "^## FILL: FALSE TRUE ")
  expect_false(grepl("auto=1", fill_line))

  survey_line <- grep("^## SURVEY:", lines, value = TRUE)
  expect_match(survey_line, "^## SURVEY: TRUE true .*&auto=1$")

  explicit_line <- grep("^## EXPLICIT:", lines, value = TRUE)
  expect_match(explicit_line, "^## EXPLICIT: 500px FALSE ")
  expect_false(grepl("auto=1", explicit_line))
})
