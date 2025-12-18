"""
Sample PySpark code with various patterns for testing the analyzer.
This file intentionally contains anti-patterns for testing purposes.
"""

from pyspark.sql import SparkSession
from pyspark.sql.functions import col, sum, avg, udf
from pyspark.sql.types import StringType

spark = SparkSession.builder.appName("SampleETL").getOrCreate()


# Anti-pattern: UDF instead of native functions
@udf(returnType=StringType())
def format_name(first, last):
    return f"{first} {last}"


def simple_transformation(input_path):
    """Good example - simple and clean."""
    df = spark.read.parquet(input_path)
    return df.filter(col("active") == True).select("id", "name", "email")


def problematic_collect(input_path):
    """Anti-pattern: Using collect() on potentially large dataset."""
    df = spark.read.parquet(input_path)
    # This will load all data into driver memory!
    all_rows = df.collect()
    return all_rows


def excessive_chaining(input_path):
    """Anti-pattern: Too many chained transformations."""
    df = spark.read.parquet(input_path)
    
    result = df \
        .filter(col("status") == "active") \
        .withColumn("full_name", format_name(col("first"), col("last"))) \
        .groupBy("department") \
        .agg(sum("salary").alias("total_salary")) \
        .orderBy("total_salary") \
        .repartition(10) \
        .distinct() \
        .limit(100)
    
    return result


def cross_join_example(path1, path2):
    """Anti-pattern: Cross join creates cartesian product."""
    df1 = spark.read.parquet(path1)
    df2 = spark.read.parquet(path2)
    
    # This is O(n * m) and very expensive!
    result = df1.crossJoin(df2)
    return result


def deeply_nested_logic(df):
    """Anti-pattern: Too much nesting."""
    if df is not None:
        if df.count() > 0:
            for partition in df.rdd.glom().collect():
                if partition:
                    for row in partition:
                        if row.value > 0:
                            if row.status == "active":
                                process_row(row)


def complex_function(df, config, options):
    """Anti-pattern: High cyclomatic complexity."""
    result = None
    
    if config.get("filter"):
        if config["filter"]["type"] == "range":
            df = df.filter(col("value").between(
                config["filter"]["min"],
                config["filter"]["max"]
            ))
        elif config["filter"]["type"] == "list":
            df = df.filter(col("value").isin(config["filter"]["values"]))
        elif config["filter"]["type"] == "regex":
            df = df.filter(col("value").rlike(config["filter"]["pattern"]))
    
    if options.get("aggregate"):
        if options["aggregate"] == "sum":
            result = df.agg(sum("value"))
        elif options["aggregate"] == "avg":
            result = df.agg(avg("value"))
        elif options["aggregate"] == "count":
            result = df.count()
        else:
            if options.get("custom_agg"):
                for agg_func in options["custom_agg"]:
                    if agg_func["enabled"]:
                        if agg_func["type"] == "percentile":
                            pass
                        elif agg_func["type"] == "stddev":
                            pass
    
    if options.get("output"):
        if options["output"]["format"] == "parquet":
            result.write.parquet(options["output"]["path"])
        elif options["output"]["format"] == "csv":
            result.write.csv(options["output"]["path"])
    
    return result


def to_pandas_example(input_path):
    """Anti-pattern: Converting large Spark DF to Pandas."""
    df = spark.read.parquet(input_path)
    # This will fail on large datasets!
    pandas_df = df.toPandas()
    return pandas_df


def multiple_shuffles(input_path):
    """Anti-pattern: Multiple expensive shuffle operations."""
    df = spark.read.parquet(input_path)
    
    result = df \
        .groupBy("category") \
        .agg(sum("amount").alias("total")) \
        .repartition(100) \
        .orderBy("total") \
        .distinct() \
        .repartition(50)
    
    return result


def python_loop_antipattern(input_path):
    """Anti-pattern: Python loop over DataFrame."""
    df = spark.read.parquet(input_path)
    
    # Very slow - should use DataFrame operations
    results = []
    for row in df.toLocalIterator():
        if row.value > threshold:
            results.append(transform(row))
    
    return results


# Good example: Well-structured code
def optimized_etl(input_path, output_path):
    """Good example - follows best practices."""
    df = spark.read.parquet(input_path)
    
    # Filter early to reduce data
    filtered = df.filter(col("active") == True)
    
    # Use native functions
    transformed = filtered.select(
        col("id"),
        col("name"),
        col("value").cast("double")
    )
    
    # Single aggregation
    aggregated = transformed.groupBy("name").agg(
        sum("value").alias("total_value")
    )
    
    # Write with partitioning
    aggregated.write.partitionBy("name").parquet(output_path)
